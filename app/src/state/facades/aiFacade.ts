/**
 * Application Service Layer — AI Domain Facade
 * UI 컴포넌트가 순수 시뮬레이션 엔진(`engine/ai/*`)을 직접 참조하지 않도록
 * 읽기 전용 쿼리·포맷터·프리뷰 인터페이스를 단일 파사드로 제공한다.
 */
export {
  clearLlmApiKey,
  getDialogueEngineModeLabel,
  getSavedLlmApiKey,
  isLlmDialogueReady,
  maybeEnhanceDialogueReplyWithLlm,
  saveLlmApiKey,
} from './llmDialogueGateway';

export {
  AGENCY_LIST,
  ensureAgentNetworkState,
  generateAgencySpecialEvents,
  getAgencyMarketIntel,
  getAgencyMeta,
  getAgencyNegotiationBonus,
} from '../../core/ai/agentNetworkEngine';
export {
  findMultiTeamTradeProposals,
  generateAiCounterOfferForProposal,
  generateTradeBlock,
  type AiCounterOfferResult,
  type TradeFinderResult,
} from '../../core/ai/aiTradeEngine';
export {
  createInitialBogState,
  getOfficeEventCatalog,
  getOfficeEventSettings,
  type BogProposal,
  type BogProposalId,
  type LeagueOfficeEventVote,
  type OfficeEventActionType,
  type OfficeEventVoteId,
} from '../../core/ai/boardOfGovernorsEngine';
export {
  CUSTOM_PROSPECT_TEMPLATES,
  computeOvrFromRatings,
} from '../../core/ai/commissionerEngine';
export {
  createInitialDeadlineCountdownState,
} from '../../core/ai/deadlineCountdownEngine';
export {
  canClaimWaiverPlayer,
  canSignBuyoutPlayer,
  computeWaiverPriorityOrder,
  createInitialDeadlineMarketState,
  getTeamWaiverPriorityRank,
} from '../../core/ai/deadlineMarketEngine';
export {
  formatTranscriptToMarkdown,
} from '../../core/ai/dialogueExportUtils';
export {
  formatRoleResolutionLabel,
} from '../../core/ai/dialogueSpeechEngine';
export {
  buildDraftNightIncomingCalls,
  evaluateDraftPickGrade,
  getDraftClockMeta,
  type DraftWarRoomCall,
} from '../../core/schedule-draft/draftWarRoomEngine';
export {
  buildLeagueGmProfiles,
  buildTeamGmProfile,
  computePivotWatchlist,
  type TeamGmIntelligenceProfile,
  type TeamMarketTier,
} from '../../core/ai/gmTendencyEngine';
export {
  buildPlayerMeetingTopic,
  canHoldPlayerMeeting,
  computeChemistryMatchModifier,
  createInitialLockerRoomState,
  ensureTeamLockerProfile,
  getChemistryStatusMeta,
  getEffectiveStarterSet,
  getMediaSentimentMeta,
  getRoleExpectationLabel,
  getRoleSatisfactionMeta,
} from '../../core/ai/narrativeEngine';
export {
  BACKCHANNEL_MODE_META,
  createInitialRumorBackchannelState,
  getAgencyBackchannelList,
  getMonitoringMeta,
  getReliabilityMeta,
  type BackchannelContactMode,
  type LeagueRumorItem,
  type RumorCategory,
} from '../../core/ai/rumorBackchannelEngine';
export {
  computeProspectFogOfWar,
  createInitialScoutingState,
  estimateUserProjectedPickSlot,
  evaluateProspectMedicalProfile,
  getCombineMeasurables,
  getScoutTripDays,
  getYoungPlayerCeilingView,
} from '../../core/schedule-draft/scoutingEngine';
