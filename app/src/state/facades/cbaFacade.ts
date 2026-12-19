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
} from '../../core/cba/businessEngine';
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
} from '../../core/cba/cbaRulesEngine';
export {
  buildTeamMultiYearCapSheet,
  evaluateExtensionEligibility,
  evaluateExtensionOffer,
  formatSeasonLabel,
  getTeamOptionDecisions,
  parsePlayerContractSchedule,
} from '../../core/cba/contractEngine';
export {
  analyzeDraftTierCliff,
  evaluateDraftNightTradeAI,
  generateDraftModalCounterOffer,
  getDraftSlotTradeValue,
  getFutureTradablePicksForDraftNight,
  type DraftModalCounterResult,
  validateDraftNightTrade,
} from '../../core/schedule-draft/draftTradeEngine';
export {
  EXPANSION_FRANCHISE_PRESETS,
  MAX_LEAGUE_TEAMS,
  MIN_LEAGUE_TEAMS,
  buildCustomFranchiseBlueprint,
  computeConferenceRealignment,
  getAvailableExpansionPool,
} from '../../core/cba/expansionEngine';
export {
  buildFiveYearPresetScenario,
  createDefaultFiveYearScenario,
  simulateFiveYearCapPlan,
  type CapTierId,
  type FiveYearCapYearProjection,
  type FiveYearPlannerScenario,
  type FiveYearPresetId,
  type SimulatedSigningItem,
} from '../../core/cba/fiveYearCapPlannerEngine';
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
} from '../../core/cba/freeAgencyEngine';
export {
  computeTeamStaffSynergy,
  createInitialFrontOfficeState,
  ensureTeamStaff,
  evaluateOwnerLuxuryTaxGate,
  getOwnerArchetypeMeta,
  getOwnerBudgetPolicy,
  getStaffRoleLabel,
} from '../../core/cba/frontOfficeEngine';
export {
  buildAiMockDraftBoard,
  evaluateTeamDraftProfile,
  getSecondRoundSalary,
} from '../../core/schedule-draft/offseasonEngine';
export {
  analyzeOffseasonOptionDecisions,
  getOffseasonTimelineStages,
} from '../../core/cba/offseasonOptionHubEngine';
export {
  PICK_PROTECTION_META,
  formatPickTransferLabel,
} from '../../core/cba/pickProtectionEngine';
export {
  QUICK_FILTER_PRESETS,
  applyQuickFilters,
  countQuickFilterMatches,
  type QuickFilterGroup,
} from '../../core/cba/playerFilterEngine';
export {
  buildHiddenScoutingNotes,
  classifyAgingArchetype,
  getAgingArchetypeLabel,
} from '../../core/cba/progressionEngine';
export {
  auditTeamRolePromises,
} from '../../core/cba/rolePromiseEngine';
export {
  buildPendingRookieScaleOffer,
  computeRookieScaleTerms,
  isInternationalProspect,
} from '../../core/schedule-draft/summerLeagueAndStashEngine';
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
} from '../../core/cba/tradeEngine';
export {
  SKILL_WORKOUT_TRACKS,
  SKILL_WORKOUT_TRACK_LIST,
  computeStartingLineupChemistry,
  createInitialTrainingCampLabState,
  getNextBadgeTier,
  getSubRatingLabel,
  type SkillWorkoutTrackId,
} from '../../core/cba/trainingCampLabEngine';
