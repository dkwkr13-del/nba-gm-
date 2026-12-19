import { create } from 'zustand';
import { getBaseLeagueData } from '../data/leagueRepository';
import {
  advanceAllStarWeekendProgress,
  buildAllStarRecapInbox,
  buildAllStarWeekendState,
  simulateAllStarGame,
  simulateDunkContest,
  simulateThreePointContest,
} from '../core/schedule-draft/allStarEngine';
import {
  generateIncomingOffersForUser,
  maybeGeneratePeriodicIncomingOffer,
  simulateAiTradesForWindow,
} from '../core/ai/aiTradeEngine';
import {
  applySeasonAwardsToPlayers,
  buildAwardsInboxMessage,
  computeLeagueStatLeaders,
  computeSeasonAwards,
  inductRetiredToHallOfFame,
  mergeSeasonIntoCareerStats,
} from '../core/analytics/awardsEngine';
import { applyRolloverObligationsToTeams } from '../core/cba/pickProtectionEngine';
import {
  applyDraftNightTrade,
  evaluateDraftNightTradeAI,
  generateAiTradeDownOffers,
  generateDraftTradeDownCounterOffer,
  maybeRunAiToAiDraftTrade,
  validateDraftNightTrade,
} from '../core/schedule-draft/draftTradeEngine';
import {
  advanceFaNegotiationRound,
  advanceFreeAgencyDay,
  applySignAndTrade,
  computeContractTotalValue,
  createEmptyExceptionUsage,
  createInitialFreeAgencyState,
  evaluateFaOfferInterest,
  evaluateSignAndTradeAI,
  finalizeFaSigningOnState,
  getExceptionCeilingForFa,
  getExceptionLabel,
  renouncePlayerBirdRights,
  toggleRfaQualifyingOffer,
  validateFaContractOffer,
  validateSignAndTrade,
} from '../core/cba/freeAgencyEngine';
import {
  createInitialFrontOfficeState,
  ensureTeamStaff,
  evaluateFrontOfficeProgress,
  evaluateOwnerLuxuryTaxGate,
  hireAssistantStaffFromMarket,
  hireHeadCoachFromMarket,
  requestOwnerBudgetApproval,
} from '../core/cba/frontOfficeEngine';
import {
  createInitialOnboardingInbox,
  createMilestoneMessages,
  getRecommendedTacticsForCoach,
  narrativeEventToInboxMessage,
} from '../core/ai/inboxEngine';
import { computeHiddenTriggersForGame, simulateMatch } from '../core/match/matchEngine';
import { applyHiddenTriggersInPlace } from '../core/match/hiddenArchetypeEngine';
import { hydrateDraftClassArchetypes } from '../core/schedule-draft/draftArchetypeEngine';
import {
  applyLiveHalftimeAdjustment,
  autoSubstituteLineup,
  callLiveTimeout,
  createLiveMatchSession,
  liveMatchToGameResult,
  simLiveToEnd,
  simLiveToQuarterEnd,
  stepLivePossession,
  substituteLivePlayer,
  updateLiveUserCoaching,
} from '../core/match/liveMatchEngine';
import {
  applyPostGameFatigueAndMedical,
  applyRehabProtocolToPlayer,
  getLoadManagementLabel,
  getRecommendedLoadManagementIds,
  isBackToBackDate,
} from '../core/match/medicalEngine';
import {
  advanceDevelopmentProgress,
  assignPlayerToGLeague,
  assignTrainingSlot,
  clearTrainingSlot,
  createInitialDevelopmentState,
  recallPlayerFromGLeague,
} from '../core/analytics/analyticsDevEngine';
import {
  advanceDeadlineCountdown,
  createInitialDeadlineCountdownState,
  evaluateDeadlineD2AutoTrigger,
  type DeadlineCountdownState,
} from '../core/ai/deadlineCountdownEngine';
import {
  createInitialRumorBackchannelState,
  executeBackchannelContact,
  refreshRumorBackchannelOnSim,
  type BackchannelContactMode,
  type RumorBackchannelState,
} from '../core/ai/rumorBackchannelEngine';
import {
  advanceTrainingCampLabOnSim,
  computeStartingLineupChemistry,
  createInitialTrainingCampLabState,
  pickBestInheritedBadge,
  runMentoringSession,
  runSkillWorkoutSession,
  type SkillWorkoutTrackId,
  type TrainingCampLabState,
} from '../core/cba/trainingCampLabEngine';
import {
  addOfficeEventToState,
  castUserBogVote,
  castUserOfficeEventVote,
  createInitialBogState,
  evaluateOfficeEventOnSim,
  finalizeBogProposalVote,
  finalizeOfficeEventVote,
  lobbyTeamOwnerOnOfficeEvent,
  lobbyTeamOwnerOnProposal,
  removeOfficeEventVote,
  updateOfficeEventRandomSettings,
  type BoardOfGovernorsState,
  type BogProposalId,
  type OfficeEventRandomSettings,
  type OfficeEventVoteId,
} from '../core/ai/boardOfGovernorsEngine';
import {
  buildHofInductionCeremony,
  buildJerseyRetirementCeremony,
  buildRingNightCeremony,
  buildSyntheticHofShowcase,
  completeDynastyCeremony,
  createChampionshipRingArtifact,
  type DynastyCeremonyPayload,
} from '../core/analytics/dynastyCeremonyEngine';
import {
  advanceDeadlineMarket,
  buildDeadlineRumors,
  canClaimWaiverPlayer,
  createInitialDeadlineMarketState,
  createWaiverEntry,
  negotiateUserPlayerBuyout,
  signBuyoutMarketPlayer,
  toggleUserWaiverClaimOnMarket,
} from '../core/ai/deadlineMarketEngine';
import {
  advanceLockerRoomProgress,
  applyNarrativeChoiceToLockerRoom,
  applyPlayerMeetingChoice,
  applyPressConferenceChoice,
  canHoldPlayerMeeting,
  createInitialLockerRoomState,
  ensureTeamLockerProfile,
  generatePressConference,
  maybeTriggerNarrativeEvent,
} from '../core/ai/narrativeEngine';
import {
  buildPreseasonProgressionReport,
  chooseAiDraftProspect,
  fillUnderstaffedAiRosters,
  generateFutureDraftClass,
  getRookieScaleSalary,
  getSecondRoundSalary,
  prospectToPlayer,
  rolloverToNextSeason,
  runDraftLottery,
} from '../core/schedule-draft/offseasonEngine';
import {
  advanceNbaCupProgress,
  createInitialNbaCupState,
  reconstructNbaCupFromSchedule,
} from '../core/schedule-draft/nbaCupEngine';
import {
  accumulatePlayoffGameStats,
  advancePlayoffRound,
  initializePlayoffs,
  simSinglePlayoffSeriesGame,
  sortConferenceStandings,
} from '../core/schedule-draft/playoffs';
import {
  chooseAdaptiveAiSeriesAdjustment,
  computeSeriesAdaptationState,
  getPlayoffAdjustmentMeta,
  getPlayoffStarCoverageMeta,
} from '../core/match/playoffTacticsEngine';
import { generateSeasonSchedule, generateSeasonScheduleBundle, getSeasonCalendarMeta } from '../core/schedule-draft/schedule';
import {
  advanceScoutingByDate,
  assignScoutToProspect,
  cancelScoutAssignment,
  createInitialScoutingState,
  inviteProspectToPrivateWorkout,
} from '../core/schedule-draft/scoutingEngine';
import {
  applyCommissionerCbaEdit,
  applyCommissionerPlayerEdit,
  createCustomProspectObject,
  customProspectToFreeAgent,
  healAllPlayersOnTeam,
  insertCustomProspectIntoDraftClass,
} from '../core/ai/commissionerEngine';
import {
  DEFAULT_LEAGUE_SETTINGS,
  LEAGUE_PRESETS,
  type LeaguePresetKey,
  normalizeLeagueSettings,
  validateSaveSnapshotJson,
} from '../core/analytics/settingsEngine';
import {
  applyStretchWaiveToTeam,
  canSignTenDayContract,
  computeRestOfSeasonVetMin,
  computeWaiveDeadCap,
  evaluateDpeApplication,
  getActiveDpe,
  getTenDayPlayerKey,
  processAiEmergencyRosterMoves,
  processExpiredTenDayContracts,
  processJan10GuaranteeDeadline,
  pruneExpiredDpeOnTeams,
  pruneExpiredTpesOnTeams,
  TWO_WAY_REGULAR_SEASON_LIMIT,
} from '../core/cba/cbaRulesEngine';
import { applyMultiTeamTrade, getTradeDeadlineDate, validateMultiTeamTradeCBA } from '../core/cba/tradeEngine';
import {
  applyRookieScaleContractSigning,
  buildPendingRookieScaleOffer,
  callUpStashedRight,
  createStashedRightFromProspect,
  isInternationalProspect,
  simulateLasVegasSummerLeague,
  stashRosteredRookie,
} from '../core/schedule-draft/summerLeagueAndStashEngine';
import {
  createInitialAgentNetworkState,
  ensureAgentNetworkState,
  recordAgencyRelationshipEvent,
} from '../core/ai/agentNetworkEngine';
import {
  resolveRolePromiseMeeting,
  type RolePromiseResolutionAction,
} from '../core/cba/rolePromiseEngine';
import type {
  ActivityLog,
  AgentNetworkState,
  AllStarWeekendState,
  CBAConfig,
  CommissionerPlayerEdit,
  ContractOptionType,
  CustomProspectDraftInput,
  DeadlineMarketState,
  DevelopmentState,
  DraftContractType,
  DraftNightTradeProposal,
  DraftProspect,
  FaContractOffer,
  FaExceptionType,
  FaNegotiationOfferDraft,
  FaNegotiationSession,
  FaRolePromise,
  FreeAgencyState,
  FreeAgent,
  FrontOfficeState,
  GameResult,
  HallOfFameInductee,
  InboxMessage,
  IncomingTradeOffer,
  InjuryRehabProtocol,
  LeagueDataFile,
  LeagueSettings,
  LeagueTradeRecord,
  LiveFoulStrategy,
  LiveMatchState,
  LoadManagementPlan,
  LockerRoomState,
  MultiTeamTradeProposal,
  NarrativeChoice,
  NarrativeEvent,
  NbaCupState,
  OffseasonState,
  PersistedGameSnapshot,
  Player,
  PlayerBoxLine,
  PlayerCareerStats,
  PlayerMeetingTopic,
  PlayerSeasonStats,
  PlayoffStarCoverage,
  PlayoffState,
  PreFaDecisionAction,
  PreFaDecisionMap,
  SavedCapPlanBookmark,
  SaveSlotMeta,
  ScheduledGame,
  ScoutingState,
  SeasonAwards,
  SeasonHistoryRecord,
  SignAndTradeProposal,
  Team,
  TeamTactics,
  TrainingFocus,
  ContractionMode,
  ContractionSummary,
  ExpansionDraftState,
  ExpansionFranchiseBlueprint,
  ExtensionOfferInput,
  GmCareerState,
  LeagueRealignmentMove,
  LeagueRecordsState,
  NewsFeedState,
  PlayoffAdjustmentId,
  PreseasonProgressionReport,
  TeamBusinessState,
  DialogueCooldownEntry,
  DialogueLiveTerms,
  DialogueSession,
  CeremonySpeechStyle,
  DialogueTranscriptEntry,
} from '../types/game';
import {
  applyCounterOfferToSession,
  buildDialogueTranscript,
  createDialogueCooldown,
  createNegotiationDialogueSession,
  getActiveDialogueCooldown,
  processDialogueUserTurn,
  updateDialogueLiveTerms,
  type DialogueWorldContext,
  type OpenDialogueRequest,
} from '../core/ai/dialogueEngine';
import { maybeEnhanceDialogueReplyWithLlm } from './facades/llmDialogueGateway';
import {
  createInitialNewsFeed,
  generateDraftNightAiTradeNews,
  generateDraftTopPickNews,
  generateEmergencyRosterNews,
  generateFaSigningNews,
  generateGameNews,
  generateMarketShiftNews,
  generatePlayoffChampionNews,
  generateStarInjuryNews,
  generateTradeNews,
  maybeGenerateWeeklyColumn,
  mergeNewsUpdates,
} from '../core/ai/newsEngine';
import {
  createInitialLeagueRecordsState,
  migrateLeagueRecordsSeededJerseys,
  retireFranchiseJersey,
  updateRecordsFromGameResult,
  updateTeamSeasonWinsRecord,
} from '../core/analytics/recordsEngine';
import {
  applyCollisionFreeJerseyNumber,
  ensureLeagueJerseyNumbers,
  resolveJerseyCollisionsAfterRetirement,
} from '../core/cba/jerseyNumberEngine';
import { detectMilestoneOvertakesAndNews } from '../core/analytics/goatAndAllTimeEngine';
import {
  applyExtensionSigning,
  parsePlayerContractSchedule,
  resolvePlayerOptionDecision,
  resolveTeamOptionDecision,
} from '../core/cba/contractEngine';
import {
  type FacilityKey,
  applyFacilityUpgrade,
  computeFacilityBonuses,
  computeOptimalTicketPrices,
  createInitialBusinessState,
  recordHomeGameBusinessRevenue,
  signBusinessDeal,
} from '../core/cba/businessEngine';
import {
  applyGmCareerDecision,
  createInitialGmCareerState,
  evaluateSeasonEndCareer,
} from '../core/analytics/gmCareerEngine';
import {
  chooseAiExpansionPick,
  computeAiProtectionList,
  createExpansionDraftState,
  executeExpansionDraftPick,
  executeLeagueContraction,
  finalizeLeagueExpansion,
  getAvailableExpansionPool,
} from '../core/cba/expansionEngine';
import { addDaysIso, computeTeamOvr, formatMillions, formatMoney } from '../utils/format';
import { deleteSnapshot, listSaveMetas, loadSnapshot, saveSnapshot } from '../db/saveLoad';

const initialData: LeagueDataFile = getBaseLeagueData();
// Phase 22: 2027 드래프트 클래스에 아키타입 템플릿 · 세부 능력치 · 비공개 붐/버스트 잠재력 적용 (결정론적)
const HYDRATED_DRAFT_2027 = hydrateDraftClassArchetypes(initialData.draft2027, 2027, { respectDocCodes: true });

function cloneInitialTeams(): Team[] {
  const cloned = structuredClone(initialData.teams).map((t) => ({
    ...t,
    wins: 0,
    losses: 0,
    homeWins: 0,
    homeLosses: 0,
    awayWins: 0,
    awayLosses: 0,
    pointsFor: 0,
    pointsAgainst: 0,
    streak: 0,
    last10: [],
  }));
  return ensureLeagueJerseyNumbers(cloned, createInitialLeagueRecordsState());
}

function cloneInitialFAs(): FreeAgent[] {
  return structuredClone(initialData.freeAgents);
}

export type ActiveTab =
  | 'home'
  | 'inbox'
  | 'news'
  | 'schedule'
  | 'allstar'
  | 'locker'
  | 'dev'
  | 'standings'
  | 'roster'
  | 'trade'
  | 'tactics'
  | 'finance'
  | 'picks'
  | 'draft'
  | 'fa'
  | 'league'
  | 'archive'
  | 'office';

interface GameStore {
  season: string;
  seasonStartYear: number;
  currentDate: string;
  gamePhase: string;
  cba: CBAConfig;
  userTeamId: string | null;
  teams: Team[];
  freeAgents: FreeAgent[];
  schedule: ScheduledGame[];
  nbaCup: NbaCupState | null;
  allStar: AllStarWeekendState | null;
  showcaseResults: Record<string, GameResult>;
  recentResults: GameResult[];
  playerStats: Record<string, PlayerSeasonStats>;
  playoffs: PlayoffState | null;
  offseason: OffseasonState | null;
  freeAgency: FreeAgencyState | null;
  upcomingDraftClass: DraftProspect[];
  activeEvent: NarrativeEvent | null;
  inbox: InboxMessage[];
  selectedMessageId: string | null;
  prepReviewed: boolean;
  leagueTrades: LeagueTradeRecord[];
  userTradeBlockIds: string[];
  counterOfferDraft: IncomingTradeOffer | null;
  tradePartnerDraftId: string | null;
  scouting: ScoutingState | null;
  currentAwards: SeasonAwards | null;
  seasonHistory: SeasonHistoryRecord[];
  careerStats: Record<string, PlayerCareerStats>;
  hallOfFame: HallOfFameInductee[];
  frontOffice: FrontOfficeState | null;
  lockerRoom: LockerRoomState | null;
  development: DevelopmentState | null;
  deadlineMarket: DeadlineMarketState | null;
  leagueSettings: LeagueSettings;
  logs: ActivityLog[];
  activeTab: ActiveTab;
  selectedPlayerId: string | null;
  profilePlayerId: string | null;
  activeBoxScore: GameResult | null;
  liveMatch: LiveMatchState | null;
  saveMetas: SaveSlotMeta[];
  toast: { message: string; tone: 'info' | 'success' | 'error' } | null;

  refreshSaveMetas: () => Promise<void>;
  selectTeam: (teamId: string) => Promise<void>;
  returnToTeamSelect: () => void;
  setActiveTab: (tab: ActiveTab) => void;
  setSelectedPlayerId: (id: string | null) => void;
  openPlayerProfile: (id: string | null) => void;
  setActiveBoxScore: (res: GameResult | null) => void;
  clearToast: () => void;

  // Inbox & Prep
  openInboxMessage: (id: string) => void;
  markMessageRead: (id: string) => void;
  markAllMessagesRead: () => void;
  resolveInboxAction: (messageId: string, choice: NarrativeChoice) => Promise<void>;
  applyInboxTactics: (messageId: string, tactics: TeamTactics) => Promise<void>;
  runAutoSeasonPrep: () => Promise<void>;

  // Incoming Trade Offers & User Trade Block
  toggleUserTradeBlock: (playerId: string) => Promise<void>;
  shopPlayerForOffers: (playerId: string) => Promise<void>;
  acceptIncomingTradeOffer: (messageId: string) => Promise<void>;
  rejectIncomingTradeOffer: (messageId: string) => Promise<void>;
  openCounterOfferInMachine: (messageId: string) => void;
  clearCounterOfferDraft: () => void;

  // Draft Scouting, Combine, Private Workouts & My Big Board
  assignScout: (scoutId: string, prospectId: string) => Promise<void>;
  cancelScout: (scoutId: string) => Promise<void>;
  inviteToPrivateWorkout: (prospectId: string) => Promise<void>;
  toggleBigBoardProspect: (prospectId: string) => Promise<void>;
  moveBigBoardProspect: (prospectId: string, direction: 'up' | 'down') => Promise<void>;

  signFreeAgent: (faId: string, salary: number, contractLabel: string, isTwoWay: boolean) => Promise<void>;
  waivePlayer: (playerId: string) => Promise<void>;
  stretchWaivePlayer: (playerId: string) => Promise<boolean>;
  convertTwoWayToStandard: (playerId: string) => Promise<void>;
  applyForDisabledPlayerException: (injuredPlayerId: string) => Promise<boolean>;
  signFreeAgentWithDpe: (faId: string) => Promise<boolean>;
  signTenDayFreeAgent: (faId: string) => Promise<boolean>;
  convertTenDayToStandard: (playerId: string) => Promise<boolean>;
  executeMultiTeamTrade: (proposal: MultiTeamTradeProposal) => Promise<void>;
  updateTactics: (tactics: TeamTactics) => Promise<void>;
  toggleStarter: (playerId: string) => Promise<void>;
  setPlayerLoadManagement: (playerId: string, plan: LoadManagementPlan) => Promise<void>;
  setPlayerRehabProtocol: (playerId: string, protocol: InjuryRehabProtocol) => Promise<void>;
  applyRecommendedLoadManagement: () => Promise<void>;
  hireHeadCoach: (
    candidateId: string,
    negotiatedTerms?: { salary?: number; yearsLeft?: number; hasBuyoutClause?: boolean }
  ) => Promise<void>;
  hireStaffMember: (
    candidateId: string,
    negotiatedTerms?: { salary?: number; yearsLeft?: number; hasBuyoutClause?: boolean }
  ) => Promise<void>;
  resolveNarrativeChoice: (choice: NarrativeChoice) => Promise<void>;

  advanceDays: (days: number) => Promise<void>;
  simNextUserGame: () => Promise<void>;
  simToRegularSeasonEnd: () => Promise<void>;
  simPlayoffRound: () => Promise<void>;

  // Phase 7A: Live Play-by-Play & Timeout Coaching
  startLiveNextGame: () => Promise<void>;
  startLivePlayoffGame: (seriesId: string) => void;
  stepLiveMatch: (possessions?: number) => void;
  simLiveQuarter: () => void;
  finishLiveMatchFast: () => void;
  callUserLiveTimeout: () => void;
  subUserLivePlayer: (outPlayerId: string, inPlayerId: string) => void;
  autoSubUserLive: (mode: 'best' | 'rested') => void;
  updateLiveCoaching: (patch: {
    tactics?: TeamTactics;
    foulStrategy?: LiveFoulStrategy;
    focusPlayerId?: string | null;
    autoRotate?: boolean;
    doubleTeamTargetId?: string | null;
    matchupDefenderId?: string | null;
    liveAdjustment?: PlayoffAdjustmentId;
    starCoverage?: PlayoffStarCoverage;
    smallBallClutch?: boolean;
  }) => void;
  applyLiveHalftimeChoice: (choiceId: import('../types/game').HalftimeAdjustmentId) => void;
  resumeLiveMatch: () => void;
  commitLiveMatchResult: () => Promise<void>;
  abortLiveMatch: () => void;

  startDraftLottery: () => Promise<void>;
  draftProspectForUser: (
    prospectId: string,
    contractType?: DraftContractType,
    waiveTwoWayPlayerId?: string
  ) => Promise<void>;
  simToNextUserDraftPick: () => Promise<void>;
  simCurrentRound: () => Promise<void>;
  simRestOfDraft: () => Promise<void>;
  executeDraftNightTrade: (
    proposal: DraftNightTradeProposal,
    options?: { agreedFromDialogue?: boolean }
  ) => Promise<boolean>;
  acceptDraftTradeDownOffer: (offerId: string) => Promise<void>;
  dismissDraftTradeDownOffer: (offerId: string) => void;
  counterDraftTradeDownOffer: (offerId: string) => { improved: boolean; summary: string; gmQuote: string };
  signUndraftedTwoWay: (prospectId: string, waiveTwoWayPlayerId?: string) => Promise<void>;
  finishUdfaAndReadyNextSeason: () => Promise<void>;

  // Phase 6A: July Offseason Free Agency, RFA 48h Matching, S&T & Cap Holds
  enterFreeAgencyPhase: () => Promise<void>;
  advanceFaDays: (days: number) => Promise<void>;
  advanceFaToMoratoriumLift: () => Promise<void>;
  submitFaOffer: (input: {
    faId: string;
    years: number;
    firstYearSalary: number;
    option: ContractOptionType;
    hasNtc: boolean;
    exceptionUsed: FaExceptionType;
    rolePromise?: FaRolePromise;
    agreedFromDialogue?: boolean;
  }) => Promise<boolean>;
  // Phase 32: Las Vegas Summer League · 1R Rookie Scale (80-120%) · Draft-and-Stash · FA Role Promise Resolution
  runLasVegasSummerLeague: () => Promise<void>;
  signRookieScaleDeal: (playerId: string, scalePct: number) => Promise<boolean>;
  stashUserDraftedRookie: (playerId: string) => Promise<boolean>;
  callUpStashedPlayer: (stashId: string) => Promise<boolean>;
  resolvePlayerRolePromise: (playerId: string, resolution: RolePromiseResolutionAction) => Promise<boolean>;
  submitSignAndTrade: (
    proposal: SignAndTradeProposal,
    options?: { agreedFromDialogue?: boolean }
  ) => Promise<boolean>;
  // Phase 30: Owner Luxury Tax Approval Gate (FA + Trade) & Multi-Round Interactive FA Negotiation
  faNegotiations: Record<string, FaNegotiationSession>;
  requestOwnerBudgetException: (
    projectedPayroll: number,
    context: 'fa' | 'trade' | 'snt',
    dealLabel?: string,
    options?: { agreedFromDialogue?: boolean }
  ) => Promise<boolean>;
  negotiateFaRound: (faId: string, offer: FaNegotiationOfferDraft) => Promise<FaNegotiationSession | null>;
  resetFaNegotiation: (faId: string) => void;
  renounceCapHold: (faId: string) => Promise<void>;
  toggleOwnRfaQo: (faId: string) => Promise<void>;
  decideRfaMatch: (offerId: string, match: boolean) => Promise<void>;
  finishFreeAgencyAndStartSeason: () => Promise<void>;
  startNextSeason: () => Promise<void>;

  saveToSlot: (slotId: number, saveName?: string) => Promise<void>;
  loadFromSlot: (slotId: number) => Promise<void>;
  deleteSlot: (slotId: number) => Promise<void>;
  exportCurrentSave: () => string | null;
  exportSlotJson: (slotId: number) => Promise<string | null>;
  importSaveJson: (jsonText: string, slotId: number, loadImmediately?: boolean) => Promise<boolean>;

  // Phase 8B: All-Star Weekend Interactive Actions
  simToAllStarBreak: () => Promise<void>;
  runAllStarThreePointContest: () => Promise<void>;
  runAllStarDunkContest: () => Promise<void>;
  runAllStarGame: () => Promise<void>;

  // Phase 8C: Locker Room Chemistry, Player Meetings & Official GM Press Conferences
  holdPlayerMeeting: (topic: PlayerMeetingTopic, choice: NarrativeChoice) => Promise<void>;
  convenePressConference: () => Promise<void>;
  answerPressConference: (choice: NarrativeChoice) => Promise<void>;

  // Phase 9C: G-League & Individual Focused Training Actions
  sendPlayerToGLeague: (playerId: string) => Promise<void>;
  recallFromGLeague: (playerId: string) => Promise<void>;
  setTrainingSlot: (slotIndex: 0 | 1 | 2, playerId: string, focus: TrainingFocus) => Promise<void>;
  clearTrainingAssignment: (slotIndex: 0 | 1 | 2) => Promise<void>;

  // Phase 9A: Trade Deadline War Room, 48h Waiver Wire & Buyout Market Actions
  requestWarRoomOffers: () => Promise<void>;
  toggleWaiverClaim: (entryId: string) => Promise<void>;
  negotiatePlayerBuyout: (playerId: string, givebackPctOverride?: number) => Promise<void>;
  signBuyoutPlayer: (candidateId: string) => Promise<void>;
  simToTradeDeadline: (target: 'warroom' | 'buyout') => Promise<void>;

  // Phase 8D: Custom League Settings
  updateLeagueSettings: (patch: Partial<LeagueSettings>) => Promise<void>;
  applyLeaguePreset: (preset: LeaguePresetKey) => Promise<void>;
  resetLeagueSettings: () => Promise<void>;

  // Phase 10A: Commissioner God Mode Actions
  commissionerEditPlayer: (playerId: string, edit: CommissionerPlayerEdit) => Promise<boolean>;
  commissionerCreateProspect: (input: CustomProspectDraftInput) => Promise<boolean>;
  commissionerUpdateCba: (
    patch: Partial<Pick<CBAConfig, 'salaryCap' | 'luxuryTax' | 'firstApron' | 'secondApron'>>
  ) => Promise<void>;
  commissionerHealTeam: (teamId: string) => Promise<void>;
  commissionerForceTrade: (proposal: MultiTeamTradeProposal) => Promise<void>;
  commissionerSetSeasonGames: (games: 82 | 58 | 29) => Promise<void>;

  // Phase 10B: Dynamic League Expansion & Contraction Actions
  expansionDraft: ExpansionDraftState | null;
  expansionModalOpen: boolean;
  lastContractionSummary: ContractionSummary | null;
  setExpansionModalOpen: (open: boolean) => void;
  startExpansionDraft: (
    newFranchises: ExpansionFranchiseBlueprint[],
    realignmentMoves: LeagueRealignmentMove[],
    takeOverTeamId: string | null
  ) => void;
  toggleUserProtectedPlayer: (playerId: string) => void;
  autoFillUserProtectionList: () => void;
  lockProtectionListsAndStartDraft: () => void;
  makeExpansionDraftPick: (playerId: string) => void;
  simNextExpansionPick: () => void;
  simAllExpansionDraft: () => void;
  finalizeExpansionDraft: () => Promise<void>;
  cancelExpansionDraft: () => void;
  executeContraction: (removeTeamIds: string[], mode: ContractionMode) => Promise<ContractionSummary | null>;

  // Phase 11A: Team Business, Arena Pricing, Facilities & Broadcast/Sponsor Center
  business: TeamBusinessState | null;
  updateTicketPrices: (general: number, vip: number) => void;
  optimizeTicketPrices: () => void;
  upgradeBusinessFacility: (facility: FacilityKey) => Promise<boolean>;
  selectBusinessDeal: (dealId: string) => Promise<boolean>;

  // Phase 12A: Multi-Year Cap, Extensions & TO/PO Decisions
  offerContractExtension: (
    playerId: string,
    offer: ExtensionOfferInput,
    options?: { agreedFromDialogue?: boolean }
  ) => Promise<boolean>;
  decideTeamOption: (
    playerId: string,
    targetSeasonStartYear: number,
    decision: 'exercised' | 'declined'
  ) => Promise<void>;
  requestPlayerOptionDecision: (playerId: string, targetSeasonStartYear: number) => Promise<boolean>;

  // Phase 9B & 12C: GM Career Review, Rival Offers & Preseason Progression Report
  gmCareer: GmCareerState;
  careerReviewModalOpen: boolean;
  preseasonReport: PreseasonProgressionReport | null;
  openCareerReviewModal: () => void;
  closeCareerReviewModal: () => void;
  resolveGmCareerDecision: (
    choice: { action: 'stay' } | { action: 'switch'; offerId: string }
  ) => Promise<void>;
  dismissPreseasonReport: () => void;

  // Phase 12B + 35-B: Playoff Tactical Adjustments, Series Adaptation, All-Time League Records & Jersey Retirement
  leagueRecords: LeagueRecordsState;
  setPlayoffSeriesAdjustment: (seriesId: string, adjustmentId: PlayoffAdjustmentId) => void;
  setPlayoffSeriesStarCoverage: (
    seriesId: string,
    coverage: PlayoffStarCoverage,
    smallBallClutch?: boolean
  ) => void;
  simSinglePlayoffGame: (seriesId: string) => Promise<void>;
  retireJerseyForUserTeam: (input: {
    jerseyNumber: number;
    playerName: string;
    playerId?: string;
    honorsLabel: string;
    dedicationNote: string;
  }) => Promise<boolean>;

  // Phase 13A: AI GM Tendencies quick-jump to Trade Machine
  openTradeWithTeam: (teamId: string) => void;
  clearTradePartnerDraft: () => void;

  // Phase 14: NBA Newsroom (News Mode)
  newsFeed: NewsFeedState;
  markNewsArticleRead: (articleId: string) => void;
  toggleBookmarkNewsArticle: (articleId: string) => void;
  markAllNewsRead: () => void;

  // Phase 28: 6/29 Offseason Option, QO & Cap Hold Decision Hub
  preFaDecisions: PreFaDecisionMap;
  setPreFaPlayerDecision: (playerId: string, decision: PreFaDecisionAction) => void;
  applyOffseasonOptionDecisions: (payload: {
    teamOptions: Record<string, 'exercised' | 'declined'>;
    preFaDecisions: PreFaDecisionMap;
    targetSeasonStartYear: number;
  }) => Promise<void>;

  // Phase 33: 전면 대화형 협상 · 면담 시스템 (공용 대화룸 · 쿨다운 · 대화록 아카이브)
  activeDialogue: DialogueSession | null;
  dialogueBusy: boolean;
  dialogueCooldowns: Record<string, DialogueCooldownEntry>;
  dialogueTranscripts: DialogueTranscriptEntry[];
  openNegotiationDialogue: (req: OpenDialogueRequest) => boolean;
  sendDialogueMessage: (text: string) => Promise<void>;
  patchDialogueTerms: (patch: Partial<DialogueLiveTerms>) => void;
  applyDialogueCounterOffer: () => void;
  finalizeDialogueAgreement: () => Promise<boolean>;
  closeDialogueSession: () => void;

  // Phase 35-A: 에이전트 관계도 · 구단 평판 네트워크
  agentNetwork: AgentNetworkState | null;

  // Phase 35-E: 트레이드 머신 ↔ 5개년 캡 플래너 시나리오 직결 & 북마크
  pendingPlannerTrade: { proposal: MultiTeamTradeProposal; label: string } | null;
  financeInitialSubTab: 'multiyear' | 'planner' | 'business' | 'cba' | null;
  savedCapPlanScenarios: SavedCapPlanBookmark[];
  openTradeInFiveYearPlanner: (proposal: MultiTeamTradeProposal, label: string) => void;
  clearPendingPlannerTrade: () => void;
  clearFinanceInitialSubTab: () => void;
  saveCapPlanBookmark: (bookmark: SavedCapPlanBookmark) => void;
  deleteCapPlanBookmark: (bookmarkId: string) => void;

  // Phase 37-C: D-Day 48시간 워룸 세이브 영속화 & 실제 2월 데드라인 D-2 자동 발동
  deadlineCountdown: DeadlineCountdownState | null;
  tradeInitialSubTab: 'deadline_live' | 'trade_tree' | null;
  initDeadlineCountdown: (opts?: { forceRestart?: boolean; autoTriggered?: boolean }) => void;
  stepDeadlineCountdown: (hoursStep: number) => void;
  openTradeDeadlineWarRoom: () => void;
  clearTradeInitialSubTab: () => void;

  // Phase 38-A: 리그 루머 보드 · 에이전트 백채널 사전 접촉 & NBA 사무국 탬퍼링 리스크
  rumorBackchannel: RumorBackchannelState | null;
  refreshRumorBackchannelBoard: () => void;
  executeBackchannelContactAction: (params: {
    agencyId: import('../types/game').AgencyId;
    targetPlayerId: string;
    mode: BackchannelContactMode;
  }) => void;

  // Phase 38-B: 트레이닝 캠프 2K 스킬·뱃지 집중 워크아웃 랩 & 베테랑-루키 멘토링 케미스트리
  trainingCampLab: TrainingCampLabState | null;
  setSkillWorkoutSlotConfig: (
    slotIndex: 0 | 1 | 2,
    playerId: string | null,
    trackId: SkillWorkoutTrackId
  ) => void;
  runSkillWorkoutDrill: (slotIndex: 0 | 1 | 2) => void;
  setMentorPairingConfig: (
    slotIndex: 0 | 1 | 2,
    mentorId: string | null,
    menteeId: string | null
  ) => void;
  runMentorPairingDrill: (slotIndex: 0 | 1 | 2) => void;

  // Phase 39-A: NBA 구단주 이사회(Board of Governors) 규정 개정 투표 & 리그 룰 진화
  boardOfGovernors: BoardOfGovernorsState | null;
  frontOfficeInitialSubTab: 'owner' | 'bog' | 'bog_events' | null;
  voteBogProposal: (proposalId: BogProposalId, vote: 'yes' | 'no') => void;
  lobbyBogTeamOwner: (
    proposalId: BogProposalId,
    targetTeamId: string,
    desiredVote: 'yes' | 'no'
  ) => void;
  finalizeBogProposal: (proposalId: BogProposalId) => void;
  conveneNewBogSummit: () => void;

  // Phase 39-B: NBA 사무국(League Office) 랜덤 이벤트 · 규정 추가/삭제 투표
  voteOfficeEvent: (eventId: OfficeEventVoteId, vote: 'yes' | 'no') => void;
  lobbyOfficeEventOwner: (
    eventId: OfficeEventVoteId,
    targetTeamId: string,
    desiredVote: 'yes' | 'no'
  ) => void;
  finalizeOfficeEvent: (eventId: OfficeEventVoteId) => void;
  addOfficeEventVote: (eventId?: OfficeEventVoteId) => void;
  deleteOfficeEventVote: (eventId: OfficeEventVoteId) => void;
  updateOfficeEventSettings: (patch: Partial<OfficeEventRandomSettings>) => void;
  openBogOfficeEventCenter: () => void;
  clearFrontOfficeInitialSubTab: () => void;

  // Phase 40-D: 파이널 우승 반지 수여식 · 영구결번 세리머니 & 다이너스티 명예의 전당 연출
  activeCeremony: DynastyCeremonyPayload | null;
  openRingCeremony: (ringId?: string) => void;
  openJerseyCeremony: (jerseyId: string) => void;
  openHofCeremony: (inducteePlayerId?: string) => void;
  completeActiveCeremony: (speechStyle: CeremonySpeechStyle) => string;
  closeActiveCeremony: () => void;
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
    teamRecord: `${team.wins}승 ${team.losses}패`,
    payroll: team.payroll,
    version: '2.1.0',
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
      schedule: state.schedule,
      nbaCup: state.nbaCup,
      allStar: state.allStar,
      showcaseResults: state.showcaseResults,
      recentResults: state.recentResults.slice(0, 120),
      playerStats: state.playerStats,
      playoffs: state.playoffs,
      offseason: state.offseason,
      freeAgency: state.freeAgency,
      inbox: state.inbox.slice(0, 80),
      prepReviewed: state.prepReviewed,
      leagueTrades: state.leagueTrades.slice(0, 120),
      userTradeBlockIds: state.userTradeBlockIds,
      scouting: state.scouting,
      currentAwards: state.currentAwards,
      seasonHistory: state.seasonHistory,
      careerStats: state.careerStats,
      hallOfFame: state.hallOfFame,
      frontOffice: state.frontOffice,
      lockerRoom: state.lockerRoom,
      development: state.development,
      deadlineMarket: state.deadlineMarket,
      deadlineCountdown: state.deadlineCountdown,
      rumorBackchannel: state.rumorBackchannel,
      trainingCampLab: state.trainingCampLab,
      boardOfGovernors: state.boardOfGovernors,
      leagueSettings: state.leagueSettings,
      expansionDraft: state.expansionDraft,
      business: state.business,
      gmCareer: state.gmCareer,
      preseasonReport: state.preseasonReport,
      leagueRecords: state.leagueRecords,
      newsFeed: state.newsFeed,
      preFaDecisions: state.preFaDecisions,
      dialogueCooldowns: state.dialogueCooldowns,
      dialogueTranscripts: state.dialogueTranscripts.slice(0, 60),
      agentNetwork: state.agentNetwork,
      savedCapPlanScenarios: state.savedCapPlanScenarios.slice(0, 3),
    },
  };
}

function applyPlayoffMedicalForGames(params: {
  teams: Team[];
  games: GameResult[];
  userTeamId: string | null;
  season: string;
  injuryFrequency: number;
  userTrainingLv: number;
  newsFeed: NewsFeedState;
}): {
  teams: Team[];
  logs: ActivityLog[];
  inbox: InboxMessage[];
  newsFeed: NewsFeedState;
} {
  if (params.games.length === 0) {
    return { teams: params.teams, logs: [], inbox: [], newsFeed: params.newsFeed };
  }
  const nextTeams = structuredClone(params.teams);
  const teamMap = new Map(nextTeams.map((t) => [t.id, t]));
  const newLogs: ActivityLog[] = [];
  const newInbox: InboxMessage[] = [];
  let nextNews = params.newsFeed;

  for (const res of params.games) {
    const home = teamMap.get(res.homeTeamId);
    const away = teamMap.get(res.awayTeamId);
    if (!home || !away) continue;

    // Phase 22: 히든 아키타입 발동 누적 (플레이오프 — 라이브 결과는 별도 산출)
    newInbox.unshift(
      ...applyHiddenTriggersInPlace(
        nextTeams,
        res.hiddenTriggers ?? computeHiddenTriggersForGame(res.gameId, res.date, home, away, true, res.eventType),
        res.date,
        params.userTeamId
      )
    );

    const prevInjHome = new Set(home.players.filter((p) => p.injury && p.injury.gamesOut > 0).map((p) => p.id));
    const prevInjAway = new Set(away.players.filter((p) => p.injury && p.injury.gamesOut > 0).map((p) => p.id));

    const lastHome = home.players.reduce<string | undefined>((m, p) => (p.lastPlayedDate && (!m || p.lastPlayedDate > m) ? p.lastPlayedDate : m), undefined);
    const lastAway = away.players.reduce<string | undefined>((m, p) => (p.lastPlayedDate && (!m || p.lastPlayedDate > m) ? p.lastPlayedDate : m), undefined);

    applyPostGameFatigueAndMedical({
      team: home,
      boxScore: res.homeBox,
      gameDate: res.date,
      lastTeamGameDate: lastHome,
      isUserTeam: home.id === params.userTeamId,
      isPlayoff: true,
      newLogs,
      newInbox,
      injuryFrequency: params.injuryFrequency,
      trainingFacilityLevel: home.id === params.userTeamId ? params.userTrainingLv : 2,
    });
    applyPostGameFatigueAndMedical({
      team: away,
      boxScore: res.awayBox,
      gameDate: res.date,
      lastTeamGameDate: lastAway,
      isUserTeam: away.id === params.userTeamId,
      isPlayoff: true,
      newLogs,
      newInbox,
      injuryFrequency: params.injuryFrequency,
      trainingFacilityLevel: away.id === params.userTeamId ? params.userTrainingLv : 2,
    });

    for (const [tm, prevSet] of [
      [home, prevInjHome],
      [away, prevInjAway],
    ] as const) {
      for (const pl of tm.players) {
        if (
          !prevSet.has(pl.id) &&
          pl.ovr >= 84 &&
          pl.injury &&
          (pl.injury.gamesOut >= 7 || pl.injury.severity === 'season')
        ) {
          const injNews = generateStarInjuryNews({
            team: tm,
            player: pl,
            date: res.date,
            season: params.season,
            isUserTeam: tm.id === params.userTeamId,
          });
          nextNews = mergeNewsUpdates(nextNews, injNews);
          if (injNews.inboxMessages.length > 0) {
            newInbox.unshift(...injNews.inboxMessages);
          }
        }
      }
    }
  }

  return { teams: nextTeams, logs: newLogs, inbox: newInbox, newsFeed: nextNews };
}

function accumulateBox(statsMap: Record<string, PlayerSeasonStats>, box: PlayerBoxLine[], teamId: string) {
  for (let i = 0; i < box.length; i++) {
    const line = box[i];
    const existing = statsMap[line.playerId];
    const g20 = line.min >= 20 ? 1 : 0;
    const g15 = line.min >= 15 && line.min < 20 ? 1 : 0;
    const lineTov = line.tov ?? 0;
    const linePf = line.pf ?? 0;
    const linePm = line.plusMinus ?? 0;
    const lineStart = (line.isStarter ?? i < 5) ? 1 : 0;
    if (!existing) {
      statsMap[line.playerId] = {
        playerId: line.playerId,
        name: line.name,
        teamId,
        pos: line.pos,
        gp: 1,
        min: line.min,
        pts: line.pts,
        reb: line.reb,
        ast: line.ast,
        stl: line.stl,
        blk: line.blk,
        fgm: line.fgm,
        fga: line.fga,
        tpm: line.tpm,
        tpa: line.tpa,
        ftm: line.ftm,
        fta: line.fta,
        games20PlusMin: g20,
        games15to19Min: g15,
        tov: lineTov,
        pf: linePf,
        plusMinus: linePm,
        starts: lineStart,
      };
    } else {
      existing.gp += 1;
      existing.min += line.min;
      existing.pts += line.pts;
      existing.reb += line.reb;
      existing.ast += line.ast;
      existing.stl += line.stl;
      existing.blk += line.blk;
      existing.fgm += line.fgm;
      existing.fga += line.fga;
      existing.tpm += line.tpm;
      existing.tpa += line.tpa;
      existing.ftm = (existing.ftm ?? 0) + line.ftm;
      existing.fta = (existing.fta ?? 0) + line.fta;
      existing.games20PlusMin = (existing.games20PlusMin ?? 0) + g20;
      existing.games15to19Min = (existing.games15to19Min ?? 0) + g15;
      existing.tov = (existing.tov ?? 0) + lineTov;
      existing.pf = (existing.pf ?? 0) + linePf;
      existing.plusMinus = (existing.plusMinus ?? 0) + linePm;
      existing.starts = (existing.starts ?? 0) + lineStart;
    }
  }
}

function applyChoiceEffectToTeam(team: Team, targetPlayerId: string | undefined, choice: NarrativeChoice) {
  if (choice.hotSeatDelta) {
    team.coach.hotSeat = Math.max(0, Math.min(100, team.coach.hotSeat + choice.hotSeatDelta));
  }
  if (targetPlayerId) {
    const pl = team.players.find((p) => p.id === targetPlayerId);
    if (pl) {
      if (choice.ovrDelta) {
        pl.ovr = Math.max(65, Math.min(99, pl.ovr + choice.ovrDelta));
        pl.ratings.off = Math.max(50, Math.min(99, pl.ratings.off + choice.ovrDelta));
        pl.ratings.sht = Math.max(50, Math.min(99, pl.ratings.sht + choice.ovrDelta));
      }
      if (choice.injuryGamesDelta && choice.injuryGamesDelta > 0) {
        pl.injury = {
          team: team.abbr,
          injury: '예방적 휴식 (Load Management)',
          status: `${choice.injuryGamesDelta}경기 휴식 예정`,
          severity: 'managed',
          gamesOut: choice.injuryGamesDelta,
          baseGamesOut: choice.injuryGamesDelta,
          rehabProtocol: 'standard',
        };
      }
    }
  }
  team.teamOvr = computeTeamOvr(team.players);
}

function runSimulationUntil(
  state: GameStore,
  targetDate: string,
  overrideResults?: Map<string, GameResult>
) {
  const nextTeams = structuredClone(state.teams);
  const teamMap = new Map(nextTeams.map((t) => [t.id, t]));
  const nextSchedule = state.schedule.map((g) => ({ ...g }));
  const nextCup = state.nbaCup
    ? structuredClone(state.nbaCup)
    : reconstructNbaCupFromSchedule(state.season, nextTeams, nextSchedule, state.seasonStartYear);
  const nextShowcaseResults: Record<string, GameResult> = { ...state.showcaseResults };
  const nextStats: Record<string, PlayerSeasonStats> = structuredClone(state.playerStats);
  let nextRecords: LeagueRecordsState = state.leagueRecords ?? createInitialLeagueRecordsState();
  let nextNews: NewsFeedState =
    state.newsFeed ?? createInitialNewsFeed(nextTeams, state.userTeamId, state.season, state.currentDate);
  const newResults: GameResult[] = [];
  const newLogs: ActivityLog[] = [];
  const newInbox: InboxMessage[] = [];
  const resultsByGameId = new Map<string, GameResult>();

  // Track each team's most recent regular-season game date for exact Back-to-Back detection
  const lastGameDateByTeam = new Map<string, string>();
  for (const prev of nextSchedule) {
    if (prev.played && !prev.isPreseason && prev.countsForStandings !== false) {
      const prevH = lastGameDateByTeam.get(prev.homeTeamId);
      if (!prevH || prev.date > prevH) lastGameDateByTeam.set(prev.homeTeamId, prev.date);
      const prevA = lastGameDateByTeam.get(prev.awayTeamId);
      if (!prevA || prev.date > prevA) lastGameDateByTeam.set(prev.awayTeamId, prev.date);
    }
  }

  // Process games day-by-day so dynamically scheduled NBA Cup knockouts run seamlessly in chronological order
  while (true) {
    let nextDay: string | null = null;
    for (const g of nextSchedule) {
      if (!g.played && g.date <= targetDate) {
        if (!nextDay || g.date < nextDay) nextDay = g.date;
      }
    }
    if (!nextDay) break;

    const dayGames = nextSchedule.filter((g) => !g.played && g.date === nextDay);
    for (const g of dayGames) {
      const home = teamMap.get(g.homeTeamId);
      const away = teamMap.get(g.awayTeamId);
      if (!home || !away) continue;

      const isCupKnockout =
        g.eventType === 'nba_cup_qf' || g.eventType === 'nba_cup_sf' || g.eventType === 'nba_cup_final';
      const countsForRegular = !g.isPreseason && g.countsForStandings !== false;

      const lastHomeDate = lastGameDateByTeam.get(home.id);
      const lastAwayDate = lastGameDateByTeam.get(away.id);
      const homeB2B = countsForRegular && isBackToBackDate(lastHomeDate, g.date);
      const awayB2B = countsForRegular && isBackToBackDate(lastAwayDate, g.date);

      const override = overrideResults?.get(g.id);
      const res =
        override ??
        simulateMatch(
          g.id,
          g.date,
          home,
          away,
          g.isPreseason,
          isCupKnockout, // Single-elimination intensity: stars always suit up for Cup knockouts
          g.eventLabel,
          {
            homeB2B,
            awayB2B,
            eventType: g.eventType,
            eventLabel: g.eventLabel,
          }
        );
      g.played = true;
      g.homeScore = res.homeScore;
      g.awayScore = res.awayScore;
      resultsByGameId.set(g.id, res);

      if (!g.isPreseason) {
        const recUpdate = updateRecordsFromGameResult({
          state: nextRecords,
          result: res,
          season: state.season,
        });
        nextRecords = recUpdate.state;
        for (const br of recUpdate.brokenRecords) {
          newLogs.unshift({
            id: `log-rec-${br.key}-${g.id}`,
            date: g.date,
            type: 'system',
            message: `🏆 [NBA 역대 신기록!] ${br.holderName} (${br.teamAbbr}) — ${br.title} ${br.value}${br.unitLabel} 경신!`,
          });
        }
        const gameNews = generateGameNews({
          result: res,
          teams: nextTeams,
          season: state.season,
          userTeamId: state.userTeamId,
          brokenRecords: recUpdate.brokenRecords,
        });
        if (gameNews.articles.length > 0 || gameNews.socialPosts.length > 0) {
          nextNews = mergeNewsUpdates(nextNews, gameNews);
          if (gameNews.inboxMessages.length > 0) {
            newInbox.unshift(...gameNews.inboxMessages);
          }
        }
      }

      if (
        isCupKnockout ||
        g.eventType === 'christmas' ||
        g.eventType === 'opening_night'
      ) {
        nextShowcaseResults[g.id] = res;
      }

      const homeWon = res.homeScore > res.awayScore;

      if (countsForRegular) {
        home.pointsFor += res.homeScore;
        home.pointsAgainst += res.awayScore;
        away.pointsFor += res.awayScore;
        away.pointsAgainst += res.homeScore;

        if (homeWon) {
          home.wins += 1;
          home.homeWins += 1;
          home.streak = home.streak > 0 ? home.streak + 1 : 1;
          home.last10 = [...home.last10.slice(-9), 'W'];
          away.losses += 1;
          away.awayLosses += 1;
          away.streak = away.streak < 0 ? away.streak - 1 : -1;
          away.last10 = [...away.last10.slice(-9), 'L'];
        } else {
          away.wins += 1;
          away.awayWins += 1;
          away.streak = away.streak > 0 ? away.streak + 1 : 1;
          away.last10 = [...away.last10.slice(-9), 'W'];
          home.losses += 1;
          home.homeLosses += 1;
          home.streak = home.streak < 0 ? home.streak - 1 : -1;
          home.last10 = [...home.last10.slice(-9), 'L'];
        }

        accumulateBox(nextStats, res.homeBox, home.id);
        accumulateBox(nextStats, res.awayBox, away.id);
        // Phase 26 CBA: 투웨이(Two-Way) 정규시즌 50경기 출전 상한 카운터 갱신
        for (const [teamObj, box] of [
          [home, res.homeBox],
          [away, res.awayBox],
        ] as const) {
          for (const line of box) {
            if (line.min <= 0) continue;
            const pl = teamObj.players.find((p) => p.id === line.playerId);
            if (!pl || !pl.isTwoWay) continue;
            const prevG = pl.twoWayGamesPlayed ?? 0;
            const nextG = Math.min(TWO_WAY_REGULAR_SEASON_LIMIT, prevG + 1);
            pl.twoWayGamesPlayed = nextG;
            if (teamObj.id === state.userTeamId && (nextG === 45 || nextG === TWO_WAY_REGULAR_SEASON_LIMIT)) {
              newLogs.unshift({
                id: `log-tw-limit-${pl.id}-${nextG}-${g.date}`,
                date: g.date,
                type: 'system',
                message:
                  nextG >= TWO_WAY_REGULAR_SEASON_LIMIT
                    ? `🚨 [투웨이 50경기 상한 도달] ${pl.name} 선수가 정규시즌 50경기를 모두 소진했습니다. 추가 출전을 위해 정규 NBA 계약으로 전환하세요.`
                    : `⚠️ [투웨이 50경기 임박] ${pl.name} 선수가 정규시즌 ${nextG}/50경기에 도달했습니다 (잔여 ${TWO_WAY_REGULAR_SEASON_LIMIT - nextG}경기).`,
              });
            }
          }
        }
        // Phase 22: 히든 아키타입 발동 누적 · 공개 시 GM 인박스 (라이브 결과는 기록만 별도 산출)
        newInbox.unshift(
          ...applyHiddenTriggersInPlace(
            nextTeams,
            res.hiddenTriggers ?? computeHiddenTriggersForGame(g.id, g.date, home, away, isCupKnockout, g.eventType),
            g.date,
            state.userTeamId
          )
        );
        const userTrainingLv = state.business?.trainingFacilityLevel ?? 2;
        const prevInjuredHome = new Set(
          home.players.filter((p) => p.injury && p.injury.gamesOut > 0).map((p) => p.id)
        );
        const prevInjuredAway = new Set(
          away.players.filter((p) => p.injury && p.injury.gamesOut > 0).map((p) => p.id)
        );
        applyPostGameFatigueAndMedical({
          team: home,
          boxScore: res.homeBox,
          gameDate: g.date,
          lastTeamGameDate: lastHomeDate,
          isUserTeam: home.id === state.userTeamId,
          newLogs,
          newInbox,
          injuryFrequency: state.leagueSettings.injuryFrequency,
          trainingFacilityLevel: home.id === state.userTeamId ? userTrainingLv : 2,
        });
        applyPostGameFatigueAndMedical({
          team: away,
          boxScore: res.awayBox,
          gameDate: g.date,
          lastTeamGameDate: lastAwayDate,
          isUserTeam: away.id === state.userTeamId,
          newLogs,
          newInbox,
          injuryFrequency: state.leagueSettings.injuryFrequency,
          trainingFacilityLevel: away.id === state.userTeamId ? userTrainingLv : 2,
        });
        for (const [tm, prevSet] of [
          [home, prevInjuredHome],
          [away, prevInjuredAway],
        ] as const) {
          for (const pl of tm.players) {
            if (
              !prevSet.has(pl.id) &&
              pl.ovr >= 84 &&
              pl.injury &&
              (pl.injury.gamesOut >= 7 || pl.injury.severity === 'season')
            ) {
              const injNews = generateStarInjuryNews({
                team: tm,
                player: pl,
                date: g.date,
                season: state.season,
                isUserTeam: tm.id === state.userTeamId,
              });
              nextNews = mergeNewsUpdates(nextNews, injNews);
              if (injNews.inboxMessages.length > 0) {
                newInbox.unshift(...injNews.inboxMessages);
              }
            }
          }
        }
        lastGameDateByTeam.set(home.id, g.date);
        lastGameDateByTeam.set(away.id, g.date);
      }

      const involvesUser = g.homeTeamId === state.userTeamId || g.awayTeamId === state.userTeamId;
      if (involvesUser) {
        newResults.unshift(res);
        const userIsHome = g.homeTeamId === state.userTeamId;
        const userWon = (userIsHome && homeWon) || (!userIsHome && !homeWon);
        const opp = userIsHome ? away : home;
        const prefix = g.isPreseason
          ? '[프리시즌]'
          : g.eventType === 'christmas'
            ? '[크리스마스]'
            : g.eventType === 'opening_night'
              ? '[개막전]'
              : g.eventType === 'nba_cup_group'
                ? '[NBA 컵 조별]'
                : isCupKnockout
                  ? '[NBA 컵 토너먼트]'
                  : '[정규시즌]';
        newLogs.unshift({
          id: `log-game-${g.id}`,
          date: g.date,
          type: 'game',
          message: `${prefix} ${userWon ? '승리' : '패배'} vs ${opp.abbr} (${res.awayTeamId} ${res.awayScore} - ${res.homeScore} ${res.homeTeamId}${res.overtime ? ' OT' : ''})`,
        });
      }
    }

    // Advance Emirates NBA Cup stage if Group Stage / QF / SF / Final completed today
    const cupScheduleChanged = advanceNbaCupProgress({
      cup: nextCup,
      schedule: nextSchedule,
      teams: nextTeams,
      userTeamId: state.userTeamId,
      currentDate: nextDay,
      resultsByGameId,
      newLogs,
      newInbox,
    });
    if (cupScheduleChanged) {
      nextSchedule.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    }
  }

  const allRegPlayed = nextSchedule
    .filter((g) => !g.isPreseason && g.countsForStandings !== false)
    .every((g) => g.played);
  let nextPhase = state.gamePhase;
  let nextPlayoffs = state.playoffs;
  let playoffsJustStarted = false;

  if (allRegPlayed) {
    nextPhase = '플레이오프';
    const winRec = updateTeamSeasonWinsRecord({
      state: nextRecords,
      teams: nextTeams,
      season: state.season,
      date: targetDate,
    });
    nextRecords = winRec.state;
    if (winRec.broken) {
      newLogs.unshift({
        id: `log-rec-wins-${Date.now()}`,
        date: targetDate,
        type: 'system',
        message: `🏆 [NBA 역대 팀 신기록!] ${winRec.broken.holderName} — 단일 시즌 ${winRec.broken.value}승 경신!`,
      });
    }
    if (!nextPlayoffs) {
      const playInOn = state.boardOfGovernors?.activeRules.playInEnabled ?? true;
      nextPlayoffs = initializePlayoffs(nextTeams, { playInEnabled: playInOn });
      playoffsJustStarted = true;
      newLogs.unshift({
        id: `log-po-start-${Date.now()}`,
        date: targetDate,
        type: 'system',
        message: playInOn
          ? `${state.season} 정규시즌 82경기가 모두 종료되었습니다! 플레이인 토너먼트 대진이 확정되었습니다.`
          : `${state.season} 정규시즌 82경기가 모두 종료되었습니다! (플레이-인 폐지 규정 발효 — 동·서부 1~8위 1라운드 직행 확정)`,
      });
    }
  } else if (targetDate >= `${state.seasonStartYear}-10-20`) {
    nextPhase = '정규시즌';
  } else if (targetDate >= `${state.seasonStartYear}-10-06`) {
    nextPhase = '프리시즌';
  } else {
    nextPhase = '트레이닝 캠프';
  }

  // Autonomous AI-to-AI League Trades (Oct 20 ~ Trade Deadline)
  const existingSeasonAiCount = state.leagueTrades.filter(
    (t) => t.season === state.season && t.isAiGenerated
  ).length;
  const aiTradeRes = state.leagueSettings.aiTradesEnabled
    ? simulateAiTradesForWindow(
        nextTeams,
        state.userTeamId,
        state.cba,
        state.currentDate,
        targetDate,
        state.season,
        state.seasonStartYear,
        existingSeasonAiCount
      )
    : { teams: nextTeams, trades: [], logs: [], inboxMessages: [] };
  const finalTeams = aiTradeRes.teams;
  const finalTeamMap = new Map(finalTeams.map((t) => [t.id, t]));
  if (aiTradeRes.trades.length > 0) {
    newLogs.unshift(...aiTradeRes.logs);
    newInbox.unshift(...aiTradeRes.inboxMessages);
    for (const tr of aiTradeRes.trades) {
      const trNews = generateTradeNews({
        record: tr,
        teams: finalTeams,
        season: state.season,
        isUserInvolved: false,
      });
      nextNews = mergeNewsUpdates(nextNews, trNews);
      if (trNews.inboxMessages.length > 0) {
        newInbox.unshift(...trNews.inboxMessages);
      }
    }
  }

  const userTeam = finalTeamMap.get(state.userTeamId ?? '');
  if (userTeam) {
    const milestones = createMilestoneMessages(
      state.currentDate,
      targetDate,
      userTeam,
      state.cba,
      state.seasonStartYear,
      playoffsJustStarted
    );
    newInbox.unshift(...milestones);

    // Trigger contextual narrative decision into Inbox (instead of blocking popup)
    const pendingCount = state.inbox.filter((m) => m.requiresAction).length;
    if (nextPhase === '정규시즌' && pendingCount < 2 && newResults.length > 0) {
      const evt = maybeTriggerNarrativeEvent(userTeam, targetDate, {
        userTradeBlockIds: state.userTradeBlockIds,
        lockerRoom: state.lockerRoom,
      });
      if (evt) {
        newInbox.unshift(narrativeEventToInboxMessage(evt, targetDate, userTeam));
      }
    }
  }

  // Expire stale incoming trade offers from prior inbox
  const updatedPrevInbox = state.inbox.map((m) => {
    if (m.tradeOffer && m.tradeOffer.status === 'pending' && targetDate > m.tradeOffer.expiresDate) {
      return {
        ...m,
        requiresAction: false,
        resolvedChoiceLabel: '기한 만료',
        tradeOffer: { ...m.tradeOffer, status: 'expired' as const },
      };
    }
    return m;
  });

  // Periodic AI incoming trade offer to user team
  const existingPendingOffers = updatedPrevInbox
    .map((m) => m.tradeOffer)
    .filter((o): o is IncomingTradeOffer => Boolean(o && o.status === 'pending'));

  const incomingOfferRes = maybeGeneratePeriodicIncomingOffer({
    teams: finalTeams,
    userTeamId: state.userTeamId,
    userTradeBlockIds: state.userTradeBlockIds,
    cba: state.cba,
    prevDate: state.currentDate,
    nextDate: targetDate,
    seasonStartYear: state.seasonStartYear,
    existingPendingOffers,
  });

  if (incomingOfferRes.messages.length > 0) {
    newInbox.unshift(...incomingOfferRes.messages);
    for (const off of incomingOfferRes.offers) {
      newLogs.unshift({
        id: `log-offer-${off.id}`,
        date: off.date,
        type: 'trade',
        message: `[트레이드 오퍼 도착] ${off.proposingTeamAbbr} GM ${off.proposingGmName} — ${off.reason}`,
      });
    }
  }

  const scoutAdvance = advanceScoutingByDate(
    state.scouting,
    state.upcomingDraftClass,
    targetDate,
    nextPlayoffs?.stage ?? null
  );
  if (scoutAdvance.inboxMessages.length > 0) {
    newInbox.unshift(...scoutAdvance.inboxMessages);
  }
  if (scoutAdvance.logs.length > 0) {
    newLogs.unshift(...scoutAdvance.logs);
  }

  let nextAwards = state.currentAwards;
  if (allRegPlayed && !nextAwards) {
    nextAwards = computeSeasonAwards(
      finalTeams,
      nextStats,
      state.season,
      state.seasonStartYear,
      state.boardOfGovernors?.activeRules.awardMinGamesFullSeason ?? 65
    );
    newInbox.unshift(buildAwardsInboxMessage(nextAwards, state.season, targetDate));
    if (nextAwards.mvp) {
      newLogs.unshift({
        id: `log-awards-${Date.now()}`,
        date: targetDate,
        type: 'system',
        message: `🏅 ${state.season} 정규시즌 어워드 발표! MVP: ${nextAwards.mvp.name} (${nextAwards.mvp.teamId})${nextAwards.roy ? ` · 신인왕: ${nextAwards.roy.name}` : ''}`,
      });
    }
  }

  const nextAllStar = advanceAllStarWeekendProgress({
    allStar: state.allStar,
    teams: finalTeams,
    playerStats: nextStats,
    season: state.season,
    seasonStartYear: state.seasonStartYear,
    userTeamId: state.userTeamId,
    currentDate: targetDate,
    newLogs,
    newInbox,
  });

  let nextFrontOffice = state.frontOffice;
  let nextLockerRoom = state.lockerRoom;
  let nextDevelopment = state.development;
  if (userTeam) {
    const baseFo =
      nextFrontOffice ??
      createInitialFrontOfficeState(userTeam, finalTeams, state.cba, targetDate);
    nextFrontOffice = evaluateFrontOfficeProgress({
      frontOffice: baseFo,
      team: userTeam,
      allTeams: finalTeams,
      cba: state.cba,
      nbaCup: nextCup,
      playoffs: nextPlayoffs,
      currentDate: targetDate,
      newInbox,
      newLogs,
    });

    const baseLr =
      nextLockerRoom ??
      createInitialLockerRoomState(userTeam, state.season, targetDate);
    const userNewResults = newResults.filter(
      (r) => r.homeTeamId === userTeam.id || r.awayTeamId === userTeam.id
    );
    const lrAdvance = advanceLockerRoomProgress({
      team: userTeam,
      lockerRoom: baseLr,
      newUserResults: userNewResults,
      currentDate: targetDate,
      playerStats: nextStats,
    });
    const userIdx = finalTeams.findIndex((t) => t.id === userTeam.id);
    if (userIdx >= 0) {
      finalTeams[userIdx] = lrAdvance.team;
    }
    nextLockerRoom = lrAdvance.lockerRoom;

    const latestUserTeam = userIdx >= 0 ? finalTeams[userIdx] : userTeam;
    const baseDev =
      nextDevelopment ??
      createInitialDevelopmentState(latestUserTeam, finalTeams, nextSchedule, targetDate);
    const devAdvance = advanceDevelopmentProgress({
      team: latestUserTeam,
      allTeams: finalTeams,
      prevTeams: state.teams,
      schedule: nextSchedule,
      development: baseDev,
      prevDate: state.currentDate,
      currentDate: targetDate,
      userGamesSimulated: userNewResults.filter((r) => !r.isPreseason).length,
      newLogs,
      trainingFacilityLevel: state.business?.trainingFacilityLevel ?? 2,
    });
    if (userIdx >= 0) {
      finalTeams[userIdx] = devAdvance.team;
    }
    nextDevelopment = devAdvance.development;
  }

  let nextBusiness = state.business;
  if (userTeam) {
    const latestUserTeam = finalTeams.find((t) => t.id === userTeam.id) ?? userTeam;
    let curBiz =
      nextBusiness && nextBusiness.teamId === latestUserTeam.id
        ? nextBusiness
        : createInitialBusinessState(latestUserTeam);
    const userHomeGames = newResults.filter(
      (r) => !r.isPreseason && r.homeTeamId === latestUserTeam.id
    );
    for (const hg of userHomeGames) {
      curBiz = recordHomeGameBusinessRevenue(
        latestUserTeam,
        curBiz,
        state.cba,
        hg.homeScore > hg.awayScore
      );
    }
    nextBusiness = curBiz;
  }

  const baseDeadlineMarket =
    state.deadlineMarket ??
    createInitialDeadlineMarketState(
      finalTeams,
      state.userTeamId,
      state.season,
      targetDate,
      state.seasonStartYear
    );
  const marketAdvance = advanceDeadlineMarket({
    market: baseDeadlineMarket,
    teams: finalTeams,
    freeAgents: state.freeAgents,
    userTeamId: state.userTeamId,
    cba: state.cba,
    prevDate: state.currentDate,
    currentDate: targetDate,
    seasonStartYear: state.seasonStartYear,
    newInbox,
    newLogs,
  });

  // Phase 13B: When an AI team declares a mid-season Fire Sale, invite them to immediately
  // pitch an urgent incoming trade offer to the user's Inbox if user has room (< 3 pending offers).
  if (
    state.userTeamId &&
    marketAdvance.newFireSaleTeamIds.length > 0 &&
    existingPendingOffers.length + incomingOfferRes.offers.length < 3
  ) {
    const fsSet = new Set(marketAdvance.newFireSaleTeamIds);
    const excludeNonFireSale = new Set(
      marketAdvance.teams
        .filter((t) => t.id !== state.userTeamId && !fsSet.has(t.id))
        .map((t) => t.id)
    );
    const fsOfferRes = generateIncomingOffersForUser({
      teams: marketAdvance.teams,
      userTeamId: state.userTeamId,
      userTradeBlockIds: state.userTradeBlockIds,
      cba: state.cba,
      currentDate: targetDate,
      seasonStartYear: state.seasonStartYear,
      excludeTeamIds: excludeNonFireSale,
      maxOffers: 1,
    });
    if (fsOfferRes.messages.length > 0) {
      const taggedMsgs = fsOfferRes.messages.map((m) => ({
        ...m,
        subject: `🔥 [파이어세일 긴급 오퍼] ${m.subject}`,
      }));
      newInbox.unshift(...taggedMsgs);
      for (const off of fsOfferRes.offers) {
        newLogs.unshift({
          id: `log-fs-offer-${off.id}`,
          date: off.date,
          type: 'trade',
          message: `🔥 [파이어세일 긴급 오퍼 도착] ${off.proposingTeamAbbr} GM ${off.proposingGmName} — 베테랑 매각 제안 도착!`,
        });
      }
    }
  }

  // Phase 14: Emit Newsroom features for any newly detected Mid-Season Market Shifts (Fire-Sale / Buyer Surge)
  const prevShiftIds = new Set((baseDeadlineMarket.marketShifts ?? []).map((s) => s.id));
  for (const sh of marketAdvance.market.marketShifts ?? []) {
    if (!prevShiftIds.has(sh.id)) {
      const shNews = generateMarketShiftNews({ shift: sh, season: state.season });
      nextNews = mergeNewsUpdates(nextNews, shNews);
    }
  }

  // Phase 14: Weekly POTW + MVP Race + Power Ranking Column every 7 regular-season days
  const weeklyBundle = maybeGenerateWeeklyColumn({
    newsFeed: nextNews,
    teams: marketAdvance.teams,
    playerStats: nextStats,
    userTeamId: state.userTeamId,
    currentDate: targetDate,
    season: state.season,
    seasonStartYear: state.seasonStartYear,
  });
  if (weeklyBundle.articles.length > 0 || weeklyBundle.socialPosts.length > 0) {
    nextNews = mergeNewsUpdates(nextNews, weeklyBundle);
  }

  // Phase 26: TPE 1년 만료 정리 + 1월 10일 비보장 계약 보장 마감 처리
  const tpePruned = pruneExpiredTpesOnTeams(marketAdvance.teams, targetDate, state.userTeamId);
  if (tpePruned.logs.length > 0) newLogs.unshift(...tpePruned.logs);

  const jan10Res = processJan10GuaranteeDeadline({
    teams: tpePruned.teams,
    prevDate: state.currentDate,
    nextDate: targetDate,
    seasonStartYear: state.seasonStartYear,
    cba: state.cba,
    userTeamId: state.userTeamId,
    jan10NoticeSent: marketAdvance.market.jan10NoticeSent,
    jan10LockedDone: marketAdvance.market.jan10LockedDone,
  });
  if (jan10Res.logs.length > 0) newLogs.unshift(...jan10Res.logs);
  if (jan10Res.inboxMessages.length > 0) newInbox.unshift(...jan10Res.inboxMessages);

  const nextDeadlineMarket: DeadlineMarketState = {
    ...marketAdvance.market,
    jan10NoticeSent: jan10Res.jan10NoticeSent,
    jan10LockedDone: jan10Res.jan10LockedDone,
  };

  // Phase 27: DPE 3월 10일 자동 만료 + 10일 계약 / 하드십 임시 로스터 만료 정리
  const dpePruned = pruneExpiredDpeOnTeams(jan10Res.teams, targetDate, state.userTeamId);
  if (dpePruned.logs.length > 0) newLogs.unshift(...dpePruned.logs);

  const tenDayRes = processExpiredTenDayContracts({
    teams: dpePruned.teams,
    freeAgents: marketAdvance.freeAgents,
    currentDate: targetDate,
    cba: state.cba,
    userTeamId: state.userTeamId,
  });
  if (tenDayRes.logs.length > 0) newLogs.unshift(...tenDayRes.logs);
  if (tenDayRes.inboxMessages.length > 0) newInbox.unshift(...tenDayRes.inboxMessages);

  // Phase 28: AI 구단 자율 DPE 신청·영입 & 하드십/10일 단기 계약 긴급 영입 + 뉴스룸 속보 발행
  // (다주 일괄 시뮬레이션 시에도 1/15 DPE 마감 · 4/4 10일 계약 창구를 놓치지 않도록 체크포인트 반영)
  const dpeCheckpoint = `${state.seasonStartYear + 1}-01-14`;
  const late10DayCheckpoint = `${state.seasonStartYear + 1}-04-03`;
  const aiCheckDates: string[] = [];
  if (state.currentDate < dpeCheckpoint && targetDate > dpeCheckpoint) {
    aiCheckDates.push(dpeCheckpoint);
  }
  if (targetDate <= `${state.seasonStartYear + 1}-04-10`) {
    aiCheckDates.push(targetDate);
  } else if (state.currentDate < late10DayCheckpoint) {
    aiCheckDates.push(late10DayCheckpoint);
  }

  let aiEmergTeams = tenDayRes.teams;
  let aiEmergFAs = tenDayRes.freeAgents;
  for (const ckDate of aiCheckDates) {
    const aiEmergRes = processAiEmergencyRosterMoves({
      teams: aiEmergTeams,
      freeAgents: aiEmergFAs,
      currentDate: ckDate,
      seasonStartYear: state.seasonStartYear,
      cba: state.cba,
      userTeamId: state.userTeamId,
      enforceSecondApron: state.leagueSettings.enforceSecondApron,
      maxSigningsPerTick: 2,
    });
    aiEmergTeams = aiEmergRes.teams;
    aiEmergFAs = aiEmergRes.freeAgents;
    if (aiEmergRes.logs.length > 0) newLogs.unshift(...aiEmergRes.logs);
    if (aiEmergRes.events.length > 0) {
      nextNews = mergeNewsUpdates(
        nextNews,
        generateEmergencyRosterNews({
          season: state.season,
          events: aiEmergRes.events,
        })
      );
    }
  }

  const teamsWithAwards =
    nextAwards && !state.currentAwards
      ? applySeasonAwardsToPlayers(aiEmergTeams, nextAwards, state.seasonStartYear)
      : aiEmergTeams;

  // Phase 37-C: 실제 2월 데드라인 D-2 자동 경보 & 48시간 워룸 영속화 동기화
  const d2Res = evaluateDeadlineD2AutoTrigger({
    existing: state.deadlineCountdown,
    teams: teamsWithAwards,
    userTeamId: state.userTeamId,
    tradeBlockIds: state.userTradeBlockIds,
    currentDate: targetDate,
    seasonStartYear: state.seasonStartYear,
    cba: state.cba,
  });
  if (d2Res.inboxMessage) {
    newInbox.unshift(d2Res.inboxMessage);
  }
  if (d2Res.logMessage) {
    newLogs.unshift({
      id: `log-d2-auto-${state.seasonStartYear}-${Date.now()}`,
      date: targetDate,
      type: 'trade',
      message: d2Res.logMessage,
    });
  }

  // Phase 38-A: 리그 루머 보드 주기적 갱신 & 탬퍼링 위험도 자연 냉각
  const nextRumorBackchannel = refreshRumorBackchannelOnSim({
    existing: state.rumorBackchannel,
    teams: teamsWithAwards,
    userTeamId: state.userTeamId,
    currentDate: targetDate,
    agentNetwork: state.agentNetwork,
  });

  // Phase 38-B: 트레이닝 캠프 워크아웃 크레딧 주간 충전 & 주전 5인 케미스트리 NetRtg 실전 동기화
  let nextTrainingCampLab = state.trainingCampLab;
  const finalTeamsWithCamp = teamsWithAwards.map((t) => {
    if (t.id !== state.userTeamId) return t;
    const campRes = advanceTrainingCampLabOnSim({
      state: state.trainingCampLab,
      team: t,
      currentDate: targetDate,
    });
    nextTrainingCampLab = campRes.state;
    return campRes.team;
  });

  // Phase 39-B: NBA 사무국 랜덤 긴급 이벤트 · 규정 추가/삭제 자동 소집 및 기한 만료 자동 표결
  const officeSim = evaluateOfficeEventOnSim({
    bog: state.boardOfGovernors,
    teams: finalTeamsWithCamp,
    userTeamId: state.userTeamId,
    season: state.season,
    seasonStartYear: state.seasonStartYear,
    currentDate: targetDate,
    cba: state.cba,
    business: nextBusiness,
    frontOffice: nextFrontOffice,
    rumorBackchannel: nextRumorBackchannel,
  });
  if (officeSim.inboxMessages.length > 0) {
    newInbox.unshift(...officeSim.inboxMessages);
  }
  if (officeSim.logMessages.length > 0) {
    officeSim.logMessages.forEach((msg, idx) => {
      newLogs.unshift({
        id: `log-office-sim-${targetDate}-${idx}-${Date.now()}`,
        date: targetDate,
        type: 'system',
        message: msg,
      });
    });
  }

  // Phase 43: 가상시즌 누적 스탯·어워드 기준 GOAT 순위 및 역대 통산기록 역전 감지 → 자동 속보 기사 발행
  if (newResults.length > 0 || (nextAwards && !state.currentAwards)) {
    const milestoneRes = detectMilestoneOvertakesAndNews({
      teams: officeSim.teams,
      userTeamId: state.userTeamId,
      careerStats: state.careerStats,
      playerStats: nextStats,
      currentAwards: nextAwards ?? state.currentAwards,
      leagueRecords: nextRecords,
      season: state.season,
      date: targetDate,
    });
    if (milestoneRes.newOvertakes.length > 0) {
      nextRecords = milestoneRes.leagueRecords;
      nextNews = mergeNewsUpdates(nextNews, milestoneRes.newsBundle);
      if (milestoneRes.newsBundle.inboxMessages.length > 0) {
        newInbox.unshift(...milestoneRes.newsBundle.inboxMessages);
      }
      if (milestoneRes.logs.length > 0) {
        newLogs.unshift(...milestoneRes.logs);
      }
    }
  }

  return {
    teams: officeSim.teams,
    freeAgents: aiEmergFAs,
    schedule: nextSchedule,
    nbaCup: nextCup,
    allStar: nextAllStar,
    showcaseResults: nextShowcaseResults,
    playerStats: nextStats,
    recentResults: [...newResults, ...state.recentResults].slice(0, 140),
    inbox: [...newInbox, ...updatedPrevInbox].slice(0, 80),
    leagueTrades: [...aiTradeRes.trades, ...state.leagueTrades].slice(0, 120),
    scouting: scoutAdvance.scouting,
    upcomingDraftClass: scoutAdvance.updatedProspects ?? state.upcomingDraftClass,
    currentAwards: nextAwards,
    frontOffice: officeSim.frontOffice,
    lockerRoom: nextLockerRoom,
    development: nextDevelopment,
    deadlineMarket: nextDeadlineMarket,
    deadlineCountdown: d2Res.state,
    deadlineD2JustTriggered: d2Res.justTriggered,
    rumorBackchannel: officeSim.rumorBackchannel,
    trainingCampLab: nextTrainingCampLab,
    boardOfGovernors: officeSim.bog,
    business: officeSim.business,
    leagueRecords: nextRecords,
    newsFeed: nextNews,
    logs: [...newLogs, ...state.logs].slice(0, 200),
    gamePhase: nextPhase,
    playoffs: nextPlayoffs,
    latestUserGame: newResults[0] ?? null,
    gamesSimulated: newResults.length,
    newInboxCount: newInbox.length,
    aiTradeCount: aiTradeRes.trades.length,
    incomingOfferCount: incomingOfferRes.offers.length,
    scoutingCompletedCount: scoutAdvance.completedCount,
    combineJustUnlocked: scoutAdvance.combineJustUnlocked,
  };
}

function executeSingleDraftPick(
  teams: Team[],
  offseason: OffseasonState,
  prospectId: string | null,
  cba: CBAConfig,
  options?: {
    userTeamId?: string | null;
    contractType?: DraftContractType;
    waiveTwoWayPlayerId?: string;
    seasonStartYear?: number;
    refreshTradeOffers?: boolean;
    leagueRecords?: LeagueRecordsState | null;
  }
): { teams: Team[]; offseason: OffseasonState; log: string } {
  const nextTeams = structuredClone(teams);
  const pickIdx = offseason.currentPickIdx;
  const slot = offseason.pickSlots[pickIdx];
  const pickNumber = slot?.pickNumber ?? pickIdx + 1;
  const round: 1 | 2 = slot?.round ?? (pickNumber <= 30 ? 1 : 2);
  const teamId = slot?.ownerTeamId ?? offseason.draftOrder[pickIdx];
  const originalTeamId = slot?.originalTeamId ?? teamId;
  const teamIdx = nextTeams.findIndex((t) => t.id === teamId);
  const team = nextTeams[teamIdx];

  const chosen =
    (prospectId ? offseason.availableProspects.find((p) => p.id === prospectId) : null) ??
    chooseAiDraftProspect(team, offseason.availableProspects, pickNumber);

  const std = team.players.filter((p) => !p.isTwoWay);
  const tw = team.players.filter((p) => p.isTwoWay);

  let effectiveContract: DraftContractType = 'rookie_scale_1r';
  if (options?.contractType === 'draft_and_stash') {
    effectiveContract = 'draft_and_stash';
  } else if (round === 2) {
    if (options?.contractType) {
      effectiveContract = options.contractType;
    } else if (pickNumber >= 48 && isInternationalProspect(chosen) && std.length >= 14) {
      effectiveContract = 'draft_and_stash';
    } else {
      // AI teams pick Two-Way in late Round 2 (#43..#60) if standard roster is full or has TW room
      effectiveContract = pickNumber >= 43 && (std.length >= 15 || tw.length < 3) ? 'two_way' : 'second_round_std';
    }
  }

  const growthMult = cba.salaryCap / 164_961_000;
  const sal =
    effectiveContract === 'draft_and_stash'
      ? 0
      : effectiveContract === 'two_way'
        ? cba.twoWaySalary
        : round === 1
          ? getRookieScaleSalary(pickNumber, growthMult)
          : getSecondRoundSalary(pickNumber, cba);

  let nextPendingRookieDeals = [...(offseason.pendingRookieScaleDeals ?? [])];

  if (effectiveContract === 'draft_and_stash') {
    const stashed = createStashedRightFromProspect({
      prospect: chosen,
      teamAbbr: team.abbr,
      pickNumber,
      round,
      draftYear: offseason.draftYear,
    });
    team.stashedRights = [...(team.stashedRights ?? []), stashed];
  } else {
    const rawNewPlayer = prospectToPlayer(chosen, team.abbr, pickNumber, offseason.draftYear, sal, effectiveContract);

    if (effectiveContract === 'two_way') {
      if (tw.length >= 3) {
        const targetWaive =
          (options?.waiveTwoWayPlayerId
            ? tw.find((p) => p.id === options.waiveTwoWayPlayerId)
            : null) ?? [...tw].sort((a, b) => a.ovr - b.ovr)[0];
        if (targetWaive) {
          team.players = team.players.filter((p) => p.id !== targetWaive.id);
        }
      }
    } else if (std.length >= 15) {
      const lowest = [...std].sort((a, b) => a.ovr - b.ovr)[0];
      team.players = team.players.filter((p) => p.id !== lowest.id);
      if (team.starterIds) {
        team.starterIds = team.starterIds.filter((id) => id !== lowest.id);
      }
    }

    const { player: newPlayer } = applyCollisionFreeJerseyNumber({
      player: rawNewPlayer,
      teamId: team.id,
      existingRoster: team.players,
      leagueRecords: options?.leagueRecords ?? createInitialLeagueRecordsState(),
    });
    team.players.push(newPlayer);
    team.payroll = team.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0) + team.deadCap;
    team.teamOvr = computeTeamOvr(team.players);

    // Phase 32 P1-2: 유저 구단 1R 지명 신인은 80~120% 루키 스케일(2+2 TO) 협상 대기열에 등록
    if (round === 1 && teamId === options?.userTeamId && effectiveContract === 'rookie_scale_1r') {
      nextPendingRookieDeals = [
        ...nextPendingRookieDeals.filter((d) => d.playerId !== newPlayer.id),
        buildPendingRookieScaleOffer({
          player: newPlayer,
          pickNumber,
          draftYear: offseason.draftYear,
          capGrowthMult: growthMult,
        }),
      ];
    }
  }

  const nextAvail = offseason.availableProspects.filter((p) => p.id !== chosen.id);
  const nextSel = [
    ...offseason.selections,
    {
      pickNumber,
      round,
      teamId,
      originalTeamId,
      prospect: chosen,
      salary: sal,
      contractType: effectiveContract,
    },
  ];
  const totalSlots = offseason.pickSlots.length || 60;
  const nextIdx = pickIdx + 1;
  const nextStage: OffseasonState['stage'] = nextIdx >= totalSlots ? 'udfa_tw' : 'draft';

  const nextOff: OffseasonState = {
    ...offseason,
    currentPickIdx: nextIdx,
    stage: nextStage,
    availableProspects: nextAvail,
    selections: nextSel,
    activeTradeOffers: [],
    pendingRookieScaleDeals: nextPendingRookieDeals,
  };

  if (
    options?.refreshTradeOffers &&
    nextStage === 'draft' &&
    options.userTeamId &&
    nextOff.pickSlots[nextIdx]?.ownerTeamId === options.userTeamId
  ) {
    nextOff.activeTradeOffers = generateAiTradeDownOffers({
      teams: nextTeams,
      userTeamId: options.userTeamId,
      offseason: nextOff,
      cba,
      seasonStartYear: options.seasonStartYear ?? offseason.draftYear - 1,
    });
  }

  const contractTag =
    effectiveContract === 'draft_and_stash'
      ? '해외 드래프트-앤-스태시'
      : effectiveContract === 'two_way'
        ? '투웨이 계약'
        : round === 1
          ? '1R 루키 스케일'
          : '2R 표준 계약';

  return {
    teams: nextTeams,
    offseason: nextOff,
    log: `[${offseason.draftYear} 드래프트 ${round}R #${pickNumber}] ${team.abbr} — ${chosen.name} (${chosen.pos}, ${contractTag}) 지명`,
  };
}

export const useGameStore = create<GameStore>((set, get) => ({
  season: initialData.meta.season,
  seasonStartYear: 2026,
  currentDate: initialData.meta.startDate,
  gamePhase: initialData.meta.startPhase,
  cba: initialData.cba,
  userTeamId: null,
  teams: cloneInitialTeams(),
  freeAgents: cloneInitialFAs(),
  schedule: [],
  nbaCup: null,
  allStar: null,
  showcaseResults: {},
  recentResults: [],
  playerStats: {},
  playoffs: null,
  offseason: null,
  freeAgency: null,
  faNegotiations: {},
  upcomingDraftClass: structuredClone(HYDRATED_DRAFT_2027),
  activeEvent: null,
  inbox: [],
  selectedMessageId: null,
  prepReviewed: false,
  leagueTrades: [],
  userTradeBlockIds: [],
  counterOfferDraft: null,
  tradePartnerDraftId: null,
  scouting: createInitialScoutingState(initialData.draft2027, 2027),
  currentAwards: null,
  seasonHistory: [],
  careerStats: {},
  hallOfFame: [],
  frontOffice: null,
  lockerRoom: null,
  development: null,
  deadlineMarket: null,
  leagueSettings: { ...DEFAULT_LEAGUE_SETTINGS },
  expansionDraft: null,
  expansionModalOpen: false,
  lastContractionSummary: null,
  business: null,
  gmCareer: createInitialGmCareerState(),
  careerReviewModalOpen: false,
  preseasonReport: null,
  leagueRecords: createInitialLeagueRecordsState(),
  newsFeed: createInitialNewsFeed(cloneInitialTeams(), null, initialData.meta.season, initialData.meta.startDate),
  preFaDecisions: {},
  activeDialogue: null,
  dialogueBusy: false,
  dialogueCooldowns: {},
  dialogueTranscripts: [],
  agentNetwork: null,
  pendingPlannerTrade: null,
  financeInitialSubTab: null,
  savedCapPlanScenarios: [],
  deadlineCountdown: null,
  tradeInitialSubTab: null,
  rumorBackchannel: null,
  trainingCampLab: null,
  boardOfGovernors: null,
  frontOfficeInitialSubTab: null,
  activeCeremony: null,
  logs: [],
  activeTab: 'home',
  selectedPlayerId: null,
  profilePlayerId: null,
  activeBoxScore: null,
  liveMatch: null,
  saveMetas: [],
  toast: null,

  refreshSaveMetas: async () => {
    try {
      const metas = await listSaveMetas();
      set({ saveMetas: metas });
    } catch {
      // ignore
    }
  },

  selectTeam: async (teamId: string) => {
    const freshTeams = cloneInitialTeams().map((t) => ensureTeamLockerProfile(ensureTeamStaff(t)));
    const freshFAs = cloneInitialFAs();
    const schedBundle = generateSeasonScheduleBundle(freshTeams, Date.now() % 100000, 2026);
    const freshCup = createInitialNbaCupState(initialData.meta.season, schedBundle.cupGroups, 2026);
    const team = freshTeams.find((t) => t.id === teamId);
    if (!team) return;

    const freshFrontOffice = createInitialFrontOfficeState(
      team,
      freshTeams,
      initialData.cba,
      initialData.meta.startDate
    );
    const freshLockerRoom = createInitialLockerRoomState(
      team,
      initialData.meta.season,
      initialData.meta.startDate
    );
    const freshDevelopment = createInitialDevelopmentState(
      team,
      freshTeams,
      schedBundle.schedule,
      initialData.meta.startDate
    );
    const freshDeadlineMarket = createInitialDeadlineMarketState(
      freshTeams,
      teamId,
      initialData.meta.season,
      initialData.meta.startDate,
      2026
    );
    const freshAgentNetwork = createInitialAgentNetworkState(teamId, initialData.meta.startDate);
    const freshRumorBackchannel = createInitialRumorBackchannelState({
      teams: freshTeams,
      userTeamId: teamId,
      currentDate: initialData.meta.startDate,
      agentNetwork: freshAgentNetwork,
    });
    const freshTrainingCampLab = createInitialTrainingCampLabState(team, initialData.meta.startDate);
    team.campChemistryNetRtgBonus = computeStartingLineupChemistry(team, freshTrainingCampLab).netRtgBonus;
    const freshBoardOfGovernors = createInitialBogState({
      teams: freshTeams,
      userTeamId: teamId,
      season: initialData.meta.season,
      seasonStartYear: 2026,
      cba: initialData.cba,
    });

    const freshDraftClass = structuredClone(HYDRATED_DRAFT_2027);
    const initInbox = createInitialOnboardingInbox(team, initialData.cba, initialData.meta.startDate, initialData.meta.season);
    const initLog: ActivityLog = {
      id: `log-init-${Date.now()}`,
      date: initialData.meta.startDate,
      type: 'system',
      message: `[${team.name}] 단장으로 부임했습니다. 구단주(${freshFrontOffice.ownerTitle}) 시즌 미션 4개, 미디어 데이 기자회견, 산하 G-리그(${freshDevelopment.affiliateName}) 및 집중 훈련 슬롯 3개가 준비되었습니다.`,
    };
    set({
      season: initialData.meta.season,
      seasonStartYear: 2026,
      currentDate: initialData.meta.startDate,
      gamePhase: '트레이닝 캠프',
      cba: structuredClone(initialData.cba),
      userTeamId: teamId,
      teams: freshTeams,
      freeAgents: freshFAs,
      schedule: schedBundle.schedule,
      nbaCup: freshCup,
      allStar: null,
      showcaseResults: {},
      recentResults: [],
      playerStats: {},
      playoffs: null,
      offseason: null,
      freeAgency: null,
      upcomingDraftClass: freshDraftClass,
      activeEvent: null,
      inbox: initInbox,
      selectedMessageId: initInbox[0]?.id ?? null,
      prepReviewed: false,
      leagueTrades: [],
      userTradeBlockIds: [],
      counterOfferDraft: null,
      scouting: createInitialScoutingState(freshDraftClass, 2027),
      currentAwards: null,
      seasonHistory: [],
      careerStats: {},
      hallOfFame: [],
      frontOffice: freshFrontOffice,
      lockerRoom: freshLockerRoom,
      development: freshDevelopment,
      deadlineMarket: freshDeadlineMarket,
      deadlineCountdown: null,
      tradeInitialSubTab: null,
      rumorBackchannel: freshRumorBackchannel,
      trainingCampLab: freshTrainingCampLab,
      boardOfGovernors: freshBoardOfGovernors,
      business: createInitialBusinessState(team),
      gmCareer: createInitialGmCareerState(),
      careerReviewModalOpen: false,
      preseasonReport: null,
      leagueRecords: createInitialLeagueRecordsState(),
      newsFeed: createInitialNewsFeed(freshTeams, teamId, initialData.meta.season, initialData.meta.startDate),
      preFaDecisions: {},
      activeDialogue: null,
      dialogueBusy: false,
      dialogueCooldowns: {},
      dialogueTranscripts: [],
      agentNetwork: freshAgentNetwork,
      pendingPlannerTrade: null,
      financeInitialSubTab: null,
      savedCapPlanScenarios: [],
      logs: [initLog],
      activeTab: 'home',
      selectedPlayerId: null,
      profilePlayerId: null,
      activeBoxScore: null,
      toast: { message: `${team.name} 2026-27 프리시즌 시작! 소식함과 미디어 데이를 확인하세요.`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  assignScout: async (scoutId, prospectId) => {
    const state = get();
    if (!state.scouting) return;
    const prospect = state.upcomingDraftClass.find((p) => p.id === prospectId);
    if (!prospect) return;

    const res = assignScoutToProspect(
      state.scouting,
      scoutId,
      prospect,
      state.currentDate,
      state.leagueSettings.scoutingSpeed
    );
    if (res.error) {
      set({ toast: { message: res.error, tone: 'error' } });
      return;
    }

    const scoutName = res.scouting.staff.find((s) => s.id === scoutId)?.name ?? '스카우트';
    const log: ActivityLog = {
      id: `log-assign-scout-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `[스카우트 파견] ${scoutName} → ${prospect.name} 현장 관찰 착수 (${res.days}일 소요 예정)`,
    };

    set({
      scouting: res.scouting,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `${scoutName} 스카우트를 ${prospect.name} 현장 관찰에 파견했습니다! (${res.days}일 후 소식함 보고)`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  cancelScout: async (scoutId) => {
    const state = get();
    if (!state.scouting) return;
    const scout = state.scouting.staff.find((s) => s.id === scoutId);
    if (!scout || !scout.assignedProspectId) return;
    const nextScouting = cancelScoutAssignment(state.scouting, scoutId);
    set({
      scouting: nextScouting,
      toast: { message: `${scout.name} 스카우트의 파견을 취소하고 복귀시켰습니다.`, tone: 'info' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  inviteToPrivateWorkout: async (prospectId) => {
    const state = get();
    if (!state.scouting || !state.userTeamId) return;
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    const prospect = state.upcomingDraftClass.find((p) => p.id === prospectId);
    if (!userTeam || !prospect) return;

    const res = inviteProspectToPrivateWorkout({
      scouting: state.scouting,
      prospect,
      userTeam,
      allTeams: state.teams,
      currentDate: state.currentDate,
      offseason: state.offseason,
    });

    if (res.status === 'error') {
      set({ toast: { message: res.message, tone: 'error' } });
      return;
    }

    const log: ActivityLog = {
      id: `log-workout-${prospectId}-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message:
        res.status === 'declined'
          ? `[워크아웃 거절] ${prospect.name} 측이 비공개 워크아웃 초청을 사양했습니다.`
          : `[비공개 워크아웃] ${prospect.name} 구단 훈련장 평가 완료`,
    };

    set({
      scouting: res.scouting,
      inbox: res.inboxMessage ? [res.inboxMessage, ...state.inbox].slice(0, 80) : state.inbox,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: res.message,
        tone: res.status === 'completed' ? 'success' : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  toggleBigBoardProspect: async (prospectId) => {
    const state = get();
    if (!state.scouting) return;
    const exists = state.scouting.bigBoardIds.includes(prospectId);
    const nextIds = exists
      ? state.scouting.bigBoardIds.filter((id) => id !== prospectId)
      : [...state.scouting.bigBoardIds, prospectId];
    set({
      scouting: { ...state.scouting, bigBoardIds: nextIds },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  moveBigBoardProspect: async (prospectId, direction) => {
    const state = get();
    if (!state.scouting) return;
    const ids = [...state.scouting.bigBoardIds];
    const idx = ids.indexOf(prospectId);
    if (idx < 0) return;
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= ids.length) return;
    [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];
    set({
      scouting: { ...state.scouting, bigBoardIds: ids },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  returnToTeamSelect: () => {
    set({
      userTeamId: null,
      selectedPlayerId: null,
      profilePlayerId: null,
      counterOfferDraft: null,
      activeBoxScore: null,
      activeEvent: null,
    });
  },

  setActiveTab: (tab) => set({ activeTab: tab }),
  setSelectedPlayerId: (id) => set({ selectedPlayerId: id }),
  openPlayerProfile: (id) => set({ profilePlayerId: id }),
  setActiveBoxScore: (res) => set({ activeBoxScore: res }),
  clearToast: () => set({ toast: null }),

  openInboxMessage: (id) => {
    set((state) => ({
      activeTab: 'inbox',
      selectedMessageId: id,
      inbox: state.inbox.map((m) => (m.id === id ? { ...m, read: true } : m)),
    }));
  },

  markMessageRead: (id) => {
    set((state) => ({
      selectedMessageId: id,
      inbox: state.inbox.map((m) => (m.id === id ? { ...m, read: true } : m)),
    }));
  },

  markAllMessagesRead: () => {
    set((state) => ({
      inbox: state.inbox.map((m) => ({ ...m, read: true })),
      toast: { message: '모든 소식을 읽음 처리했습니다.', tone: 'info' },
    }));
  },

  resolveInboxAction: async (messageId, choice) => {
    const state = get();
    if (!state.userTeamId) return;
    const msg = state.inbox.find((m) => m.id === messageId);
    if (!msg || !msg.requiresAction) return;

    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const nextTeams = structuredClone(state.teams);
    applyChoiceEffectToTeam(nextTeams[idx], msg.targetPlayerId, choice);

    const baseLr =
      state.lockerRoom ??
      createInitialLockerRoomState(nextTeams[idx], state.season, state.currentDate);
    const lrRes = applyNarrativeChoiceToLockerRoom({
      team: nextTeams[idx],
      lockerRoom: baseLr,
      title: msg.subject,
      targetPlayerId: msg.targetPlayerId,
      choice,
      currentDate: state.currentDate,
    });
    nextTeams[idx] = lrRes.team;

    let nextFo = state.frontOffice;
    if (nextFo && lrRes.trustDelta !== 0) {
      nextFo = {
        ...nextFo,
        gmTrust: Math.max(0, Math.min(100, nextFo.gmTrust + lrRes.trustDelta)),
      };
    }

    const nextInbox = state.inbox.map((m) =>
      m.id === messageId
        ? { ...m, read: true, requiresAction: false, resolvedChoiceLabel: choice.label }
        : m
    );

    const log: ActivityLog = {
      id: `log-inbox-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: choice.logText,
    };

    set({
      teams: nextTeams,
      inbox: nextInbox,
      lockerRoom: lrRes.lockerRoom,
      frontOffice: nextFo,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: choice.logText, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  applyInboxTactics: async (messageId, tactics) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const nextTeams = [...state.teams];
    nextTeams[idx] = { ...nextTeams[idx], tactics };
    const nextInbox = state.inbox.map((m) =>
      m.id === messageId ? { ...m, read: true, resolvedChoiceLabel: '추천 전술 적용 완료' } : m
    );

    set({
      teams: nextTeams,
      inbox: nextInbox,
      logs: [
        {
          id: `log-tac-${Date.now()}`,
          date: state.currentDate,
          type: 'system',
          message: `[전술] ${nextTeams[idx].coach.name} 감독의 추천 전술을 적용했습니다.`,
        },
        ...state.logs,
      ],
      toast: { message: '감독 추천 전술이 즉시 적용되었습니다!', tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  runAutoSeasonPrep: async () => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const nextTeams = structuredClone(state.teams);
    const team = nextTeams[idx];

    // Pick top 5 healthy standard players as starters
    const healthyStd = team.players
      .filter((p) => !p.isTwoWay && (!p.injury || p.injury.gamesOut <= 0))
      .sort((a, b) => b.ovr - a.ovr);
    const fallbackStd = team.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
    const chosenStarters = (healthyStd.length >= 5 ? healthyStd : fallbackStd).slice(0, 5).map((p) => p.id);

    const recTactics = getRecommendedTacticsForCoach(team.coach.archetype);
    team.starterIds = chosenStarters;
    team.tactics = recTactics;

    // Mark non-action briefing emails read
    const nextInbox = state.inbox.map((m) => (!m.requiresAction ? { ...m, read: true } : m));

    const log: ActivityLog = {
      id: `log-autoprep-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `[수석 보좌관 자동 준비] 건강한 최적 스타팅 5 구성 및 ${team.coach.name} 감독 추천 전술 세팅 완료.`,
    };

    set({
      teams: nextTeams,
      inbox: nextInbox,
      prepReviewed: true,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: '수석 보좌관이 스타팅 5와 추천 전술을 자동 세팅했습니다!', tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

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

    const rawNewPlayer: Player = {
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
      subRatings: fa.subRatings,
      badges: fa.badges,
      hiddenProfile: fa.hiddenProfile,
      archetypeState: fa.archetypeState,
      hiddenArchetypes: fa.hiddenArchetypes,
      injury: null,
    };

    const { player: newPlayer, assignment: jerseyAssign } = applyCollisionFreeJerseyNumber({
      player: rawNewPlayer,
      teamId: team.id,
      existingRoster: team.players,
      leagueRecords: state.leagueRecords,
    });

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
    const jerseyNote = jerseyAssign.reassigned
      ? ` · 등번호 #${jerseyAssign.jerseyNumber} 자동 배정 (${jerseyAssign.reason ?? '충돌 회피'})`
      : ` · 등번호 #${jerseyAssign.jerseyNumber}`;
    const log: ActivityLog = {
      id: `log-sign-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `${fa.name} (${fa.pos}, OVR ${fa.ovr}) 영입 — ${contractLabel} (${formatMoney(newPlayer.salary)})${jerseyNote}`,
    };

    const faNews = generateFaSigningNews({
      playerName: fa.name,
      pos: fa.pos,
      ovr: fa.ovr,
      salary: newPlayer.salary,
      contractLabel,
      team: nextTeam,
      date: state.currentDate,
      season: state.season,
    });
    const nextNewsFeed = mergeNewsUpdates(state.newsFeed, faNews);

    set({
      teams: nextTeams,
      freeAgents: nextFAs,
      newsFeed: nextNewsFeed,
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
    const waiveQuote = computeWaiveDeadCap(player, state.currentDate, state.seasonStartYear, state.cba);
    const addedDeadCap = waiveQuote.deadCap;
    const nextPayroll = Math.max(0, team.payroll - waiveQuote.capSaved);
    const nextDeadNote =
      addedDeadCap > 0
        ? team.deadCapNote === '없음'
          ? `${player.name} ($${(addedDeadCap / 1_000_000).toFixed(2)}M${waiveQuote.isNonGuaranteedWaive ? ' 비보장 일할' : ''})`
          : `${team.deadCapNote}, ${player.name} ($${(addedDeadCap / 1_000_000).toFixed(2)}M${waiveQuote.isNonGuaranteedWaive ? ' 비보장 일할' : ''})`
        : team.deadCapNote;

    const nextTeam: Team = {
      ...team,
      players: nextPlayers,
      payroll: nextPayroll,
      deadCap: team.deadCap + addedDeadCap,
      deadCapNote: nextDeadNote,
      teamOvr: computeTeamOvr(nextPlayers),
    };

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = nextTeam;

    const useWaiverWire = !player.isTwoWay && (state.gamePhase === '정규시즌' || state.gamePhase === '프리시즌');
    let nextMarket = state.deadlineMarket;
    let nextFreeAgents = state.freeAgents;

    if (useWaiverWire) {
      const baseMarket =
        nextMarket ??
        createInitialDeadlineMarketState(
          nextTeams,
          state.userTeamId,
          state.season,
          state.currentDate,
          state.seasonStartYear
        );
      const waiverEntry = createWaiverEntry(team, player, state.currentDate, 'waived');
      nextMarket = {
        ...baseMarket,
        waiverWire: [waiverEntry, ...baseMarket.waiverWire].slice(0, 40),
      };
    } else {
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
      nextFreeAgents = [returnedFA, ...state.freeAgents];
    }

    const log: ActivityLog = {
      id: `log-waive-${Date.now()}`,
      date: state.currentDate,
      type: 'waive',
      message: waiveQuote.isNonGuaranteedWaive
        ? `[1/10 전 비보장 웨이브] ${player.name} 방출 — 데드캡 +${formatMoney(addedDeadCap)} · 샐러리캡 ${formatMoney(waiveQuote.capSaved)} 절감!`
        : `${player.name} ${useWaiverWire ? '48시간 웨이버 공시' : '웨이브 처리'}${addedDeadCap > 0 ? ` (데드캡 +${formatMoney(addedDeadCap)})` : ' (투웨이 슬롯 확보)'}`,
    };

    set({
      teams: nextTeams,
      freeAgents: nextFreeAgents,
      deadlineMarket: nextMarket,
      userTradeBlockIds: state.userTradeBlockIds.filter((id) => id !== playerId),
      logs: [log, ...state.logs],
      selectedPlayerId: state.selectedPlayerId === playerId ? null : state.selectedPlayerId,
      toast: {
        message: waiveQuote.isNonGuaranteedWaive
          ? `✅ ${player.name} 비보장 조기 웨이브 완료! (캡 ${formatMoney(waiveQuote.capSaved)} 즉시 절감)`
          : useWaiverWire
            ? `${player.name} 48시간 웨이버 공시 완료 (타 구단 클레임 시 데드캡 절감)`
            : `${player.name} 웨이브 완료`,
        tone: waiveQuote.isNonGuaranteedWaive ? 'success' : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  stretchWaivePlayer: async (playerId) => {
    const state = get();
    if (!state.userTeamId) return false;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return false;

    const team = state.teams[teamIdx];
    const targetPlayer = team.players.find((p) => p.id === playerId);
    if (!targetPlayer) {
      set({ toast: { message: '해당 선수를 로스터에서 찾을 수 없습니다.', tone: 'error' } });
      return false;
    }

    const curStdCount = team.players.filter((p) => !p.isTwoWay).length;
    if (!targetPlayer.isTwoWay && curStdCount <= 10) {
      set({
        toast: {
          message: '최소 표준 로스터(10명) 미만으로는 스트레치 방출할 수 없습니다.',
          tone: 'error',
        },
      });
      return false;
    }

    const explicitSchedule = parsePlayerContractSchedule(targetPlayer, state.seasonStartYear, 6);
    const res = applyStretchWaiveToTeam({
      team,
      playerId,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
      cba: state.cba,
      explicitSchedule,
    });

    if (!res.ok || !res.player || !res.entry) {
      set({
        toast: {
          message: res.reason ?? '스트레치 프로비전 방출 조건을 충족하지 못했습니다.',
          tone: 'error',
        },
      });
      return false;
    }

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = res.team;

    const useWaiverWire =
      !res.player.isTwoWay && (state.gamePhase === '정규시즌' || state.gamePhase === '프리시즌');
    let nextMarket = state.deadlineMarket;
    let nextFreeAgents = state.freeAgents;

    if (useWaiverWire) {
      const baseMarket =
        nextMarket ??
        createInitialDeadlineMarketState(
          nextTeams,
          state.userTeamId,
          state.season,
          state.currentDate,
          state.seasonStartYear
        );
      const waiverEntry = createWaiverEntry(team, res.player, state.currentDate, 'waived');
      nextMarket = {
        ...baseMarket,
        waiverWire: [waiverEntry, ...baseMarket.waiverWire].slice(0, 40),
      };
    } else {
      const returnedFA: FreeAgent = {
        id: `fa-stretch-${Date.now()}`,
        name: res.player.name,
        pos: res.player.pos,
        age: res.player.age,
        expectedDeal: 'Vet Min',
        askingSalary: state.cba.vetMinCapHit,
        draft: res.player.draft,
        note: `${team.abbr}에서 스트레치 방출됨`,
        ovr: res.player.ovr,
        ratings: res.player.ratings,
      };
      nextFreeAgents = [returnedFA, ...state.freeAgents];
    }

    const q = res.quote;
    const log: ActivityLog = {
      id: `log-stretch-${Date.now()}`,
      date: state.currentDate,
      type: 'waive',
      message: `✂️ [스트레치 프로비전 방출] ${res.player.name} — 잔여 보장 ${formatMoney(q.totalRemainingGuaranteed)} → ${q.stretchYears}년 분할(연 ${formatMoney(q.annualDeadCap)}) · 올해 캡 ${formatMoney(q.immediateCapRelief)} 즉시 절감!`,
    };

    set({
      teams: nextTeams,
      freeAgents: nextFreeAgents,
      deadlineMarket: nextMarket,
      userTradeBlockIds: state.userTradeBlockIds.filter((id) => id !== playerId),
      logs: [log, ...state.logs].slice(0, 200),
      selectedPlayerId: state.selectedPlayerId === playerId ? null : state.selectedPlayerId,
      toast: {
        message: `✂️ ${res.player.name} 스트레치 방출 완료! (${q.stretchYears}년 × 연 ${formatMoney(q.annualDeadCap)} · 올해 ${formatMoney(q.immediateCapRelief)} 절감)`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  convertTwoWayToStandard: async (playerId) => {
    const state = get();
    if (!state.userTeamId) return;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return;

    const team = state.teams[teamIdx];
    const player = team.players.find((p) => p.id === playerId);
    if (!player || !player.isTwoWay) return;

    const stdCount = team.players.filter((p) => !p.isTwoWay).length;
    if (stdCount >= 15) {
      set({
        toast: {
          message: '표준 로스터 15명이 가득 찼습니다. 먼저 1명을 웨이브하거나 트레이드해야 정규 전환이 가능합니다.',
          tone: 'error',
        },
      });
      return;
    }

    const convertSalary = state.cba.vetMinCapHit;
    const nextPayroll = team.payroll + convertSalary;
    if (team.hardCap === '1st' && nextPayroll > state.cba.firstApron) {
      set({
        toast: {
          message: '1st Apron 하드캡 초과로 정규 계약 전환이 불가합니다.',
          tone: 'error',
        },
      });
      return;
    }
    if (state.leagueSettings.enforceSecondApron && team.hardCap === '2nd' && nextPayroll > state.cba.secondApron) {
      set({
        toast: {
          message: '2nd Apron 하드캡 초과로 정규 계약 전환이 불가합니다.',
          tone: 'error',
        },
      });
      return;
    }

    const contractLabel = `1yr/Min (${state.season}) 정규 전환`;
    const nextPlayers = team.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            isTwoWay: false,
            twoWayGamesPlayed: undefined,
            isExpiring: true,
            salary: convertSalary,
            contract: contractLabel,
            contractHistory: [
              {
                season: state.season,
                date: state.currentDate,
                teamAbbr: team.abbr,
                type: 'fa_signing' as const,
                summary: `투웨이 → 정규 NBA 계약 전환 (플레이오프 출전 자격 해금 · ${formatMoney(convertSalary)})`,
                annualSalary: convertSalary,
              },
              ...(p.contractHistory ?? []),
            ],
          }
        : p
    );

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = {
      ...team,
      players: nextPlayers,
      payroll: nextPayroll,
      teamOvr: computeTeamOvr(nextPlayers),
    };

    const log: ActivityLog = {
      id: `log-tw-conv-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `✅ ${player.name} 투웨이 → 정규 NBA 계약 전환 완료 (${formatMoney(convertSalary)} · 플레이오프 출전 가능)`,
    };

    set({
      teams: nextTeams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `${player.name} 선수를 정규 계약으로 전환했습니다! 이제 플레이오프 출전이 가능합니다.`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  applyForDisabledPlayerException: async (injuredPlayerId) => {
    const state = get();
    if (!state.userTeamId) return false;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return false;
    const team = state.teams[teamIdx];

    const res = evaluateDpeApplication({
      team,
      injuredPlayerId,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
      cba: state.cba,
      enforceSecondApron: state.leagueSettings.enforceSecondApron,
    });

    if (!res.approved || !res.dpe) {
      set({ toast: { message: res.reason ?? 'DPE 심사 요건을 충족하지 못했습니다.', tone: 'error' } });
      return false;
    }

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = { ...team, disabledPlayerException: res.dpe };

    const amtM = (res.dpe.amount / 1_000_000).toFixed(2);
    const log: ActivityLog = {
      id: `log-dpe-grant-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `🏥 [DPE 승인] ${res.dpe.injuredPlayerName} 시즌 아웃 판정 — $${amtM}M 부상 예외조항 발급 (만료 ${res.dpe.expiresDate})`,
    };
    const msg: InboxMessage = {
      id: `msg-dpe-grant-${res.dpe.id}`,
      date: state.currentDate,
      category: 'scouting',
      senderName: 'NBA 리그 독립 의료 심사위원회',
      senderRole: 'Disabled Player Exception Approval',
      subject: `🏥 [DPE 공식 승인] $${amtM}M 부상 예외조항 발급 완료`,
      body:
        `NBA 독립 의료진이 ${res.dpe.injuredPlayerName} 선수의 시즌 아웃 장기 결장을 공식 확인해 ${team.name} 구단에 부상 예외조항(DPE)을 승인했습니다.\n\n` +
        `▶ 발급 금액: $${amtM}M (연봉 50% vs Non-Tax MLE 중 적은 금액)\n` +
        `▶ 사용 기한: ${res.dpe.expiresDate} (3월 10일 만료)\n` +
        `▶ 용도: 1년 만기 FA 영입 또는 1년 만기 웨이버 클레임(단회 사용)`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'finance',
      quickLinkLabel: 'DPE · 긴급 로스터 센터 이동',
    };

    set({
      teams: nextTeams,
      inbox: [msg, ...state.inbox].slice(0, 80),
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `🏥 $${amtM}M 부상 예외조항(DPE) 승인 완료! (만료 ${res.dpe.expiresDate})`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  signFreeAgentWithDpe: async (faId) => {
    const state = get();
    if (!state.userTeamId) return false;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    const fa = state.freeAgents.find((f) => f.id === faId);
    if (teamIdx < 0 || !fa) return false;

    const team = state.teams[teamIdx];
    const stdCount = team.players.filter((p) => !p.isTwoWay).length;
    if (stdCount >= 15) {
      set({ toast: { message: '표준 로스터(15인)가 가득 찼습니다. 먼저 1명을 웨이브하세요.', tone: 'error' } });
      return false;
    }

    const offerSalary = Math.max(
      state.cba.vetMinCapHit,
      Math.min(fa.askingSalary || state.cba.vetMinCapHit, team.disabledPlayerException?.amount ?? 0)
    );
    const dpeCheck = getActiveDpe({
      team,
      cba: state.cba,
      currentDate: state.currentDate,
      enforceSecondApron: state.leagueSettings.enforceSecondApron,
      incomingSalary: offerSalary,
    });
    if (!dpeCheck.dpe || !dpeCheck.usable) {
      set({ toast: { message: dpeCheck.reason ?? '사용 가능한 부상 예외조항(DPE)이 없습니다.', tone: 'error' } });
      return false;
    }

    const contractLabel = `1yr/DPE (${state.season})`;
    const rawNewPlayer: Player = {
      id: `${team.abbr.toLowerCase()}-dpe-${fa.id}`,
      name: fa.name,
      pos: fa.pos,
      age: fa.age,
      salary: offerSalary,
      contract: contractLabel,
      draft: fa.draft,
      isTwoWay: false,
      isExpiring: true,
      ovr: fa.ovr,
      ratings: fa.ratings,
      subRatings: fa.subRatings,
      badges: fa.badges,
      hiddenProfile: fa.hiddenProfile,
      archetypeState: fa.archetypeState,
      hiddenArchetypes: fa.hiddenArchetypes,
      injury: null,
      contractHistory: [
        {
          season: state.season,
          date: state.currentDate,
          teamAbbr: team.abbr,
          type: 'fa_signing',
          summary: `부상 예외조항(DPE) 1년 긴급 영입 (${formatMoney(offerSalary)})`,
          annualSalary: offerSalary,
        },
      ],
    };

    const { player: newPlayer } = applyCollisionFreeJerseyNumber({
      player: rawNewPlayer,
      teamId: team.id,
      existingRoster: team.players,
      leagueRecords: state.leagueRecords,
    });
    const nextPlayers = [...team.players, newPlayer];
    const nextTeam: Team = {
      ...team,
      players: nextPlayers,
      payroll: team.payroll + offerSalary,
      teamOvr: computeTeamOvr(nextPlayers),
      disabledPlayerException: {
        ...dpeCheck.dpe,
        used: true,
        usedOnPlayerName: fa.name,
      },
    };
    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = nextTeam;
    const nextFAs = state.freeAgents.filter((f) => f.id !== faId);

    const log: ActivityLog = {
      id: `log-dpe-sign-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `🏥 [DPE 영입] #${newPlayer.jerseyNumber} ${fa.name} (${fa.pos}, OVR ${fa.ovr}) — 1년 ${formatMoney(offerSalary)} 계약 완료 (DPE 소진)`,
    };
    const faNews = generateFaSigningNews({
      playerName: fa.name,
      pos: fa.pos,
      ovr: fa.ovr,
      salary: offerSalary,
      contractLabel,
      team: nextTeam,
      date: state.currentDate,
      season: state.season,
    });

    set({
      teams: nextTeams,
      freeAgents: nextFAs,
      newsFeed: mergeNewsUpdates(state.newsFeed, faNews),
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `🏥 DPE 예외조항으로 #${newPlayer.jerseyNumber} ${fa.name} 1년 계약 체결 완료!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  signTenDayFreeAgent: async (faId) => {
    const state = get();
    if (!state.userTeamId) return false;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    const fa = state.freeAgents.find((f) => f.id === faId);
    if (teamIdx < 0 || !fa) return false;

    const team = state.teams[teamIdx];
    const check = canSignTenDayContract({
      team,
      faName: fa.name,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
      cba: state.cba,
    });
    if (!check.eligible) {
      set({ toast: { message: check.reason ?? '10일 단기 계약 체결 불가', tone: 'error' } });
      return false;
    }

    const contractLabel = check.isHardship
      ? `10일 하드십 (${check.nextStint}차 · ~${check.expiresDate})`
      : `10일 단기 (${check.nextStint}차 · ~${check.expiresDate})`;

    const rawNewPlayer: Player = {
      id: `${team.abbr.toLowerCase()}-10d-${fa.id}`,
      name: fa.name,
      pos: fa.pos,
      age: fa.age,
      salary: check.proratedSalary,
      contract: contractLabel,
      draft: fa.draft,
      isTwoWay: false,
      isExpiring: true,
      ovr: fa.ovr,
      ratings: fa.ratings,
      subRatings: fa.subRatings,
      badges: fa.badges,
      hiddenProfile: fa.hiddenProfile,
      archetypeState: fa.archetypeState,
      hiddenArchetypes: fa.hiddenArchetypes,
      injury: null,
      tenDayContract: {
        signedDate: state.currentDate,
        expiresDate: check.expiresDate,
        stintNumber: check.nextStint,
        isHardship: check.isHardship,
        proratedSalary: check.proratedSalary,
        gamesPlayedOnDeal: 0,
      },
      contractHistory: [
        {
          season: state.season,
          date: state.currentDate,
          teamAbbr: team.abbr,
          type: 'fa_signing',
          summary: `${contractLabel} (${formatMoney(check.proratedSalary)})`,
          annualSalary: check.proratedSalary,
        },
      ],
    };

    const { player: newPlayer } = applyCollisionFreeJerseyNumber({
      player: rawNewPlayer,
      teamId: team.id,
      existingRoster: team.players,
      leagueRecords: state.leagueRecords,
    });
    const nextPlayers = [...team.players, newPlayer];
    const pKey = getTenDayPlayerKey(fa.name);
    const nextHistory = {
      ...(team.tenDayHistory ?? {}),
      [pKey]: check.nextStint,
    };
    const nextTeam: Team = {
      ...team,
      players: nextPlayers,
      payroll: team.payroll + (check.isHardship ? 0 : check.proratedSalary),
      teamOvr: computeTeamOvr(nextPlayers),
      tenDayHistory: nextHistory,
    };

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = nextTeam;
    const nextFAs = state.freeAgents.filter((f) => f.id !== faId);

    const log: ActivityLog = {
      id: `log-10d-sign-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `⚡ [${check.isHardship ? '하드십 긴급 ' : ''}${check.nextStint}차 10일 계약] ${fa.name} (${fa.pos} · OVR ${fa.ovr}) 영입 (${formatMoney(check.proratedSalary)} · 만료 ${check.expiresDate})`,
    };

    set({
      teams: nextTeams,
      freeAgents: nextFAs,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `⚡ ${fa.name} ${check.isHardship ? '하드십 긴급 ' : ''}${check.nextStint}차 10일 계약 체결 완료! (~${check.expiresDate})`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  convertTenDayToStandard: async (playerId) => {
    const state = get();
    if (!state.userTeamId) return false;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return false;

    const team = state.teams[teamIdx];
    const player = team.players.find((p) => p.id === playerId);
    if (!player || !player.tenDayContract) return false;

    const stdCount = team.players.filter((p) => !p.isTwoWay).length;
    if (stdCount > 15) {
      set({
        toast: {
          message: '현재 하드십 임시 슬롯으로 15인을 초과 중입니다. 정규 전환 전 다른 선수 1명을 웨이브해 15인 이내로 맞춰주세요.',
          tone: 'error',
        },
      });
      return false;
    }

    const rosSalary = computeRestOfSeasonVetMin(state.currentDate, state.seasonStartYear, state.cba);
    const prevCountedSalary = player.tenDayContract.isHardship ? 0 : player.salary;
    const delta = Math.max(0, rosSalary - prevCountedSalary);
    const nextPayroll = team.payroll + delta;

    if (team.hardCap === '1st' && nextPayroll > state.cba.firstApron) {
      set({ toast: { message: '1st Apron 하드캡 초과로 잔여 시즌 정규 전환이 불가합니다.', tone: 'error' } });
      return false;
    }
    if (state.leagueSettings.enforceSecondApron && team.hardCap === '2nd' && nextPayroll > state.cba.secondApron) {
      set({ toast: { message: '2nd Apron 하드캡 초과로 잔여 시즌 정규 전환이 불가합니다.', tone: 'error' } });
      return false;
    }

    const contractLabel = `1yr/ROS Min (${state.season}) 정규 전환`;
    const nextPlayers = team.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            tenDayContract: null,
            salary: rosSalary,
            contract: contractLabel,
            isExpiring: true,
            contractHistory: [
              {
                season: state.season,
                date: state.currentDate,
                teamAbbr: team.abbr,
                type: 'fa_signing' as const,
                summary: `10일 계약 → 잔여 시즌 정규 계약 전환 (${formatMoney(rosSalary)})`,
                annualSalary: rosSalary,
              },
              ...(p.contractHistory ?? []),
            ],
          }
        : p
    );

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = {
      ...team,
      players: nextPlayers,
      payroll: nextPayroll,
      teamOvr: computeTeamOvr(nextPlayers),
    };

    const log: ActivityLog = {
      id: `log-10d-conv-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `✅ [정규 전환] ${player.name} 선수의 10일 계약을 잔여 시즌 정규 계약(${formatMoney(rosSalary)})으로 전환했습니다.`,
    };

    set({
      teams: nextTeams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `✅ ${player.name} 잔여 시즌 정규 계약 전환 완료!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  toggleUserTradeBlock: async (playerId) => {
    const state = get();
    if (!state.userTeamId) return;
    const team = state.teams.find((t) => t.id === state.userTeamId);
    const player = team?.players.find((p) => p.id === playerId);
    if (!player) return;
    if (player.isTwoWay) {
      set({ toast: { message: '투웨이(TW) 선수는 트레이드 블록에 등록할 수 없습니다.', tone: 'error' } });
      return;
    }

    const exists = state.userTradeBlockIds.includes(playerId);
    const nextIds = exists
      ? state.userTradeBlockIds.filter((id) => id !== playerId)
      : [...state.userTradeBlockIds, playerId];

    set({
      userTradeBlockIds: nextIds,
      toast: {
        message: exists
          ? `${player.name} 선수를 트레이드 블록에서 내렸습니다.`
          : `${player.name} 선수를 트레이드 블록에 등록했습니다! AI 단장들이 오퍼를 보낼 수 있습니다.`,
        tone: exists ? 'info' : 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  shopPlayerForOffers: async (playerId) => {
    const state = get();
    if (!state.userTeamId) return;
    const team = state.teams.find((t) => t.id === state.userTeamId);
    const player = team?.players.find((p) => p.id === playerId);
    if (!player) return;

    const nextBlock = state.userTradeBlockIds.includes(playerId)
      ? state.userTradeBlockIds
      : [...state.userTradeBlockIds, playerId];

    const pendingTeams = new Set(
      state.inbox
        .map((m) => m.tradeOffer)
        .filter((o): o is IncomingTradeOffer => Boolean(o && o.status === 'pending'))
        .map((o) => o.proposingTeamId)
    );

    const res = generateIncomingOffersForUser({
      teams: state.teams,
      userTeamId: state.userTeamId,
      userTradeBlockIds: nextBlock,
      cba: state.cba,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
      focusPlayerId: playerId,
      excludeTeamIds: pendingTeams,
      maxOffers: 2,
    });

    if (res.messages.length === 0) {
      set({
        userTradeBlockIds: nextBlock,
        toast: {
          message: `현재 CBA·연봉 조건에 맞는 ${player.name} 즉시 영입 오퍼를 제시할 AI 구단이 없습니다. (트레이드 블록 등록 완료)`,
          tone: 'info',
        },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return;
    }

    const newLogs: ActivityLog[] = res.offers.map((off) => ({
      id: `log-shop-${off.id}`,
      date: state.currentDate,
      type: 'trade',
      message: `[트레이드 오퍼 도착] ${off.proposingTeamAbbr} GM ${off.proposingGmName} — ${player.name} 영입 공식 제안`,
    }));

    set({
      userTradeBlockIds: nextBlock,
      inbox: [...res.messages, ...state.inbox].slice(0, 80),
      selectedMessageId: res.messages[0].id,
      activeTab: 'inbox',
      logs: [...newLogs, ...state.logs].slice(0, 200),
      toast: {
        message: `📩 ${player.name} 영입 오퍼 ${res.messages.length}건이 소식함에 도착했습니다!`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  acceptIncomingTradeOffer: async (messageId) => {
    const state = get();
    if (!state.userTeamId) return;
    const msg = state.inbox.find((m) => m.id === messageId);
    const offer = msg?.tradeOffer;
    if (!msg || !offer || offer.status !== 'pending') return;

    // Re-validate against live teams & CBA
    const teamsMap = new Map(state.teams.map((t) => [t.id, t]));
    const check = validateMultiTeamTradeCBA(
      teamsMap,
      offer.proposal,
      state.cba,
      state.currentDate,
      state.seasonStartYear,
      {
        enforceSecondApron: state.leagueSettings.enforceSecondApron,
        secondApronAllowTwoPlayerAgg:
          state.boardOfGovernors?.activeRules.secondApronAllowTwoPlayerAgg ?? false,
      }
    );
    if (!check.valid || state.currentDate > offer.expiresDate) {
      const nextInbox = state.inbox.map((m) =>
        m.id === messageId && m.tradeOffer
          ? {
              ...m,
              read: true,
              requiresAction: false,
              resolvedChoiceLabel: '기한 만료 / 로스터 변동으로 무효',
              tradeOffer: { ...m.tradeOffer, status: 'expired' as const },
            }
          : m
      );
      set({
        inbox: nextInbox,
        toast: {
          message: `이 제안은 유효 기간이 지났거나 로스터·CBA 변동으로 실행할 수 없습니다: ${check.reasons[0] ?? '만료됨'}`,
          tone: 'error',
        },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return;
    }

    const { teams: nextTeams, record } = applyMultiTeamTrade(
      state.teams,
      offer.proposal,
      state.currentDate,
      state.season,
      false,
      state.cba
    );

    const movedUserIds = new Set(
      offer.proposal.playerTransfers.filter((tr) => tr.fromTeamId === state.userTeamId).map((tr) => tr.playerId)
    );

    const nextInbox = state.inbox.map((m) =>
      m.id === messageId && m.tradeOffer
        ? {
            ...m,
            read: true,
            requiresAction: false,
            resolvedChoiceLabel: `오퍼 수락 완료 (${offer.proposingTeamAbbr} ↔ ${state.userTeamId})`,
            tradeOffer: { ...m.tradeOffer, status: 'accepted' as const },
          }
        : m
    );

    const log: ActivityLog = {
      id: `log-accept-offer-${Date.now()}`,
      date: state.currentDate,
      type: 'trade',
      message: `[오퍼 수락 성사] ${record.headline}`,
    };

    set({
      teams: nextTeams,
      leagueTrades: [record, ...state.leagueTrades].slice(0, 120),
      userTradeBlockIds: state.userTradeBlockIds.filter((id) => !movedUserIds.has(id)),
      counterOfferDraft: state.counterOfferDraft?.inboxMessageId === messageId ? null : state.counterOfferDraft,
      inbox: nextInbox,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `${offer.proposingTeamAbbr} 트레이드 오퍼 수락 완료!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  rejectIncomingTradeOffer: async (messageId) => {
    const state = get();
    const msg = state.inbox.find((m) => m.id === messageId);
    const offer = msg?.tradeOffer;
    if (!msg || !offer || offer.status !== 'pending') return;

    const nextInbox = state.inbox.map((m) =>
      m.id === messageId && m.tradeOffer
        ? {
            ...m,
            read: true,
            requiresAction: false,
            resolvedChoiceLabel: '제안 거절',
            tradeOffer: { ...m.tradeOffer, status: 'rejected' as const },
          }
        : m
    );

    set({
      inbox: nextInbox,
      counterOfferDraft: state.counterOfferDraft?.inboxMessageId === messageId ? null : state.counterOfferDraft,
      toast: { message: `${offer.proposingTeamAbbr}의 트레이드 제안을 정중히 거절했습니다.`, tone: 'info' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  openCounterOfferInMachine: (messageId) => {
    const state = get();
    const msg = state.inbox.find((m) => m.id === messageId);
    const offer = msg?.tradeOffer;
    if (!msg || !offer) return;
    set({
      inbox: state.inbox.map((m) => (m.id === messageId ? { ...m, read: true } : m)),
      counterOfferDraft: offer,
      activeTab: 'trade',
      toast: {
        message: `${offer.proposingTeamAbbr} 오퍼를 트레이드 머신에 불러왔습니다. 선수·픽을 수정해 역제안하세요!`,
        tone: 'info',
      },
    });
  },

  clearCounterOfferDraft: () => set({ counterOfferDraft: null }),

  openTradeWithTeam: (teamId: string) => {
    const state = get();
    const target = state.teams.find((t) => t.id === teamId);
    if (!target || target.id === state.userTeamId) return;
    set({
      tradePartnerDraftId: teamId,
      counterOfferDraft: null,
      activeTab: 'trade',
      toast: {
        message: `🤝 ${target.name} (${target.abbr} · GM ${target.gm.name})와의 트레이드 협상 테이블을 열었습니다.`,
        tone: 'info',
      },
    });
  },

  clearTradePartnerDraft: () => set({ tradePartnerDraftId: null }),

  executeMultiTeamTrade: async (proposal) => {
    const state = get();
    if (!state.userTeamId) return;

    // Phase 30: 구단주 사치세 · 2nd Apron 예산 승인 게이트 (트레이드 포함)
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (userTeam && proposal.teamIds.includes(userTeam.id)) {
      const cbaPre = validateMultiTeamTradeCBA(
        new Map(state.teams.map((t) => [t.id, t])),
        proposal,
        state.cba,
        state.currentDate,
        state.seasonStartYear,
        {
        enforceSecondApron: state.leagueSettings.enforceSecondApron,
        secondApronAllowTwoPlayerAgg:
          state.boardOfGovernors?.activeRules.secondApronAllowTwoPlayerAgg ?? false,
      }
      );
      const userPostPayroll = cbaPre.perTeam[userTeam.id]?.postPayroll ?? userTeam.payroll;
      const gate = evaluateOwnerLuxuryTaxGate({
        team: userTeam,
        projectedPayroll: userPostPayroll,
        context: 'trade',
        frontOffice: state.frontOffice,
        cba: state.cba,
        seasonStartYear: state.seasonStartYear,
      });
      if (!gate.allowed) {
        set({
          toast: {
            message: `⛔ ${gate.reason} (트레이드 머신에서 [구단주 예산 승인 요청]을 먼저 완료하세요)`,
            tone: 'error',
          },
        });
        return;
      }
    }

    const { teams: nextTeams, record } = applyMultiTeamTrade(
      state.teams,
      proposal,
      state.currentDate,
      state.season,
      false,
      state.cba
    );

    const movedUserIds = new Set(
      proposal.playerTransfers.filter((tr) => tr.fromTeamId === state.userTeamId).map((tr) => tr.playerId)
    );

    const bodyLines = record.summary.map((s) => {
      const items = [...s.receivedPlayers, ...s.receivedPicks];
      return `▶ ${s.teamId} 영입:\n  • ${items.length > 0 ? items.join('\n  • ') : '없음'}`;
    });

    const log: ActivityLog = {
      id: `log-trade-${Date.now()}`,
      date: state.currentDate,
      type: 'trade',
      message: `[트레이드 성사] ${record.headline}`,
    };

    const tradeMail: InboxMessage = {
      id: `msg-trade-${record.id}`,
      date: state.currentDate,
      category: 'scouting',
      senderName: 'NBA 리그 사무국 (트레이드 승인)',
      senderRole: 'Trade Call Official',
      subject: record.isMultiTeam
        ? `[공식 발표 · 3팀 빅딜] ${record.headline}`
        : `[공식 발표] ${record.headline}`,
      body:
        `NBA 사무국이 ${record.teams.join(', ')} 간 ${record.isMultiTeam ? '3팀 다자간 ' : ''}트레이드를 공식 승인했습니다.\n\n` +
        `${bodyLines.join('\n\n')}\n\n` +
        `새로 합류한 선수들은 즉시 출전이 가능합니다. [전술 & 로테이션] 탭에서 스타팅 5를 재점검해 주세요.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'tactics',
      quickLinkLabel: '라인업 조정하기',
    };

    // If executed as a Counter Offer to an existing Inbox offer, resolve that Inbox item
    const draftMsgId = state.counterOfferDraft?.inboxMessageId;
    const baseInbox = draftMsgId
      ? state.inbox.map((m) =>
          m.id === draftMsgId && m.tradeOffer
            ? {
                ...m,
                read: true,
                requiresAction: false,
                resolvedChoiceLabel: '역제안 수정 후 최종 성사!',
                tradeOffer: { ...m.tradeOffer, status: 'countered' as const },
              }
            : m
        )
      : state.inbox;

    const tradeNews = generateTradeNews({
      record,
      teams: nextTeams,
      season: state.season,
      isUserInvolved: true,
    });
    const nextNewsFeed = mergeNewsUpdates(state.newsFeed, tradeNews);

    set({
      teams: nextTeams,
      leagueTrades: [record, ...state.leagueTrades].slice(0, 120),
      userTradeBlockIds: state.userTradeBlockIds.filter((id) => !movedUserIds.has(id)),
      counterOfferDraft: null,
      newsFeed: nextNewsFeed,
      inbox: [tradeMail, ...baseInbox].slice(0, 80),
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: draftMsgId
          ? `역제안 수정 협상 성사! (${record.teams.join(' ↔ ')})`
          : record.isMultiTeam
            ? `3팀 다자간 트레이드 성사!`
            : `${record.teams.join(' ↔ ')} 트레이드 성사!`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  updateTactics: async (tactics) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;
    const nextTeams = [...state.teams];
    nextTeams[idx] = { ...nextTeams[idx], tactics };
    set({
      teams: nextTeams,
      toast: { message: '팀 전술 설정이 저장되었습니다.', tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  toggleStarter: async (playerId) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;
    const team = state.teams[idx];
    const current =
      team.starterIds && team.starterIds.length > 0
        ? [...team.starterIds]
        : [...team.players]
            .filter((p) => !p.isTwoWay)
            .sort((a, b) => b.ovr - a.ovr)
            .slice(0, 5)
            .map((p) => p.id);

    let nextStarters: string[];
    if (current.includes(playerId)) {
      nextStarters = current.filter((id) => id !== playerId);
    } else {
      if (current.length >= 5) {
        set({ toast: { message: '스타팅 5명이 이미 선택되어 있습니다. 먼저 1명을 벤치로 내려주세요.', tone: 'error' } });
        return;
      }
      nextStarters = [...current, playerId];
    }

    const nextTeams = [...state.teams];
    nextTeams[idx] = { ...team, starterIds: nextStarters };
    set({ teams: nextTeams });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  setPlayerLoadManagement: async (playerId, plan) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;
    const nextTeams = structuredClone(state.teams);
    const pl = nextTeams[idx].players.find((p) => p.id === playerId);
    if (!pl) return;

    pl.loadManagement = plan;
    const log: ActivityLog = {
      id: `log-lm-${playerId}-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `[로드 매니지먼트] ${pl.name} — [${getLoadManagementLabel(plan)}] 지시 설정`,
    };
    set({
      teams: nextTeams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `${pl.name}: ${getLoadManagementLabel(plan)} 적용 완료`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  setPlayerRehabProtocol: async (playerId, protocol) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;
    const nextTeams = structuredClone(state.teams);
    const pIdx = nextTeams[idx].players.findIndex((p) => p.id === playerId);
    if (pIdx < 0) return;

    const res = applyRehabProtocolToPlayer(nextTeams[idx].players[pIdx], protocol);
    nextTeams[idx].players[pIdx] = res.player;
    const log: ActivityLog = {
      id: `log-rehab-${playerId}-${Date.now()}`,
      date: state.currentDate,
      type: 'injury',
      message: `[재활 프로토콜] ${res.note}`,
    };
    set({
      teams: nextTeams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: res.note, tone: 'info' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  applyRecommendedLoadManagement: async () => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;
    const nextTeams = structuredClone(state.teams);
    const team = nextTeams[idx];
    const recIds = new Set(getRecommendedLoadManagementIds(team));

    let appliedCount = 0;
    let restNextAssigned = 0;
    const sortedPlayers = [...team.players].sort((a, b) => (b.fatigue ?? 0) - (a.fatigue ?? 0));
    for (const p of sortedPlayers) {
      if (recIds.has(p.id)) {
        if ((p.fatigue ?? 0) >= 84 && restNextAssigned < 2) {
          p.loadManagement = 'rest_next';
          restNextAssigned += 1;
        } else {
          p.loadManagement = 'rest_b2b';
        }
        appliedCount += 1;
      }
    }

    const log: ActivityLog = {
      id: `log-lm-auto-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `[메디컬 일괄 설정] 베테랑·고피로 선수 ${appliedCount}명에게 B2B 휴식/로드 매니지먼트 자동 적용`,
    };
    set({
      teams: nextTeams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message:
          appliedCount > 0
            ? `메디컬 권장 로드 매니지먼트를 ${appliedCount}명에게 적용했습니다!`
            : '현재 추가 로드 매니지먼트가 필요한 고피로/베테랑 선수가 없습니다.',
        tone: appliedCount > 0 ? 'success' : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  hireHeadCoach: async (candidateId, negotiatedTerms) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const baseFo =
      state.frontOffice ??
      createInitialFrontOfficeState(state.teams[idx], state.teams, state.cba, state.currentDate);
    const res = hireHeadCoachFromMarket({
      frontOffice: baseFo,
      team: state.teams[idx],
      candidateId,
      currentDate: state.currentDate,
      negotiatedTerms,
    });
    if (!res.ok) {
      set({ toast: { message: res.note, tone: 'error' } });
      return;
    }

    const nextTeams = structuredClone(state.teams);
    nextTeams[idx] = res.team;
    set({
      teams: nextTeams,
      frontOffice: res.frontOffice,
      inbox: res.inboxMessage ? [res.inboxMessage, ...state.inbox].slice(0, 80) : state.inbox,
      logs: res.log ? [res.log, ...state.logs].slice(0, 200) : state.logs,
      toast: { message: res.note, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  hireStaffMember: async (candidateId, negotiatedTerms) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const baseFo =
      state.frontOffice ??
      createInitialFrontOfficeState(state.teams[idx], state.teams, state.cba, state.currentDate);
    const res = hireAssistantStaffFromMarket({
      frontOffice: baseFo,
      team: state.teams[idx],
      candidateId,
      currentDate: state.currentDate,
      negotiatedTerms,
    });
    if (!res.ok) {
      set({ toast: { message: res.note, tone: 'error' } });
      return;
    }

    const nextTeams = structuredClone(state.teams);
    nextTeams[idx] = res.team;
    set({
      teams: nextTeams,
      frontOffice: res.frontOffice,
      logs: res.log ? [res.log, ...state.logs].slice(0, 200) : state.logs,
      toast: { message: res.note, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  resolveNarrativeChoice: async (choice) => {
    const state = get();
    if (!state.userTeamId || !state.activeEvent) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const nextTeams = structuredClone(state.teams);
    applyChoiceEffectToTeam(nextTeams[idx], state.activeEvent.targetPlayerId, choice);

    const baseLr =
      state.lockerRoom ??
      createInitialLockerRoomState(nextTeams[idx], state.season, state.currentDate);
    const lrRes = applyNarrativeChoiceToLockerRoom({
      team: nextTeams[idx],
      lockerRoom: baseLr,
      title: state.activeEvent.title,
      targetPlayerId: state.activeEvent.targetPlayerId,
      choice,
      currentDate: state.currentDate,
    });
    nextTeams[idx] = lrRes.team;

    let nextFo = state.frontOffice;
    if (nextFo && lrRes.trustDelta !== 0) {
      nextFo = {
        ...nextFo,
        gmTrust: Math.max(0, Math.min(100, nextFo.gmTrust + lrRes.trustDelta)),
      };
    }

    const log: ActivityLog = {
      id: `log-evt-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: choice.logText,
    };

    set({
      teams: nextTeams,
      lockerRoom: lrRes.lockerRoom,
      frontOffice: nextFo,
      activeEvent: null,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: choice.logText, tone: 'info' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  holdPlayerMeeting: async (topic, choice) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;
    const userTeam = state.teams[idx];
    const targetPlayer = userTeam.players.find((p) => p.id === topic.playerId);
    if (!targetPlayer) return;

    const cd = canHoldPlayerMeeting(targetPlayer, state.currentDate);
    if (!cd.allowed) {
      set({
        toast: {
          message: `${targetPlayer.name} 선수와는 ${cd.cooldownRemainingDays}일 후 다시 1:1 면담이 가능합니다.`,
          tone: 'error',
        },
      });
      return;
    }

    const baseLr =
      state.lockerRoom ??
      createInitialLockerRoomState(userTeam, state.season, state.currentDate);
    const res = applyPlayerMeetingChoice({
      team: userTeam,
      lockerRoom: baseLr,
      topic,
      choice,
      currentDate: state.currentDate,
    });

    const nextTeams = [...state.teams];
    res.team.teamOvr = computeTeamOvr(res.team.players);
    nextTeams[idx] = res.team;

    let nextFo = state.frontOffice;
    if (nextFo && res.trustDelta !== 0) {
      nextFo = {
        ...nextFo,
        gmTrust: Math.max(0, Math.min(100, nextFo.gmTrust + res.trustDelta)),
      };
    }

    const log: ActivityLog = {
      id: `log-meet-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: choice.logText,
    };

    set({
      teams: nextTeams,
      lockerRoom: res.lockerRoom,
      frontOffice: nextFo,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: choice.logText, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  convenePressConference: async () => {
    const state = get();
    if (!state.userTeamId) return;
    const team = state.teams.find((t) => t.id === state.userTeamId);
    if (!team) return;

    const baseLr =
      state.lockerRoom ??
      createInitialLockerRoomState(team, state.season, state.currentDate);
    if (baseLr.activePressConference) {
      set({ toast: { message: '이미 진행 대기 중인 공식 기자회견이 있습니다.', tone: 'info' } });
      return;
    }
    if (baseLr.pressCooldownUntil && state.currentDate < baseLr.pressCooldownUntil) {
      set({
        toast: {
          message: `다음 공식 기자회견은 ${baseLr.pressCooldownUntil}부터 소집할 수 있습니다.`,
          tone: 'error',
        },
      });
      return;
    }

    const reason =
      team.streak <= -3
        ? 'lose_streak'
        : team.streak >= 3
          ? 'win_streak'
          : 'manual';
    const nextTopic = generatePressConference(team, state.currentDate, reason);
    set({
      lockerRoom: { ...baseLr, activePressConference: nextTopic },
      toast: { message: `🎙️ ${nextTopic.outlet} 공식 기자회견이 소집되었습니다.`, tone: 'info' },
    });
  },

  answerPressConference: async (choice) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const userTeam = state.teams[idx];
    const baseLr =
      state.lockerRoom ??
      createInitialLockerRoomState(userTeam, state.season, state.currentDate);
    const activePress = baseLr.activePressConference;
    if (!activePress) return;

    const res = applyPressConferenceChoice({
      team: userTeam,
      lockerRoom: baseLr,
      topic: activePress,
      choice,
      currentDate: state.currentDate,
    });

    const nextTeams = [...state.teams];
    nextTeams[idx] = res.team;

    let nextFo = state.frontOffice;
    if (nextFo && res.trustDelta !== 0) {
      nextFo = {
        ...nextFo,
        gmTrust: Math.max(0, Math.min(100, nextFo.gmTrust + res.trustDelta)),
      };
    }

    const log: ActivityLog = {
      id: `log-press-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: choice.logText,
    };

    set({
      teams: nextTeams,
      lockerRoom: res.lockerRoom,
      frontOffice: nextFo,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: choice.logText, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  sendPlayerToGLeague: async (playerId) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const userTeam = state.teams[idx];
    const res = assignPlayerToGLeague(userTeam, playerId);
    if (res.error) {
      set({ toast: { message: res.error, tone: 'error' } });
      return;
    }

    const baseDev =
      state.development ??
      createInitialDevelopmentState(res.team, state.teams, state.schedule, state.currentDate);
    const nextTeams = [...state.teams];
    nextTeams[idx] = res.team;
    const msg = `[G-리그 파견] ${res.playerName} 선수를 산하 팀 ${baseDev.affiliateName}로 파견했습니다.`;
    set({
      teams: nextTeams,
      development: baseDev,
      logs: [{ id: `log-gl-send-${Date.now()}`, date: state.currentDate, type: 'system' as const, message: msg }, ...state.logs].slice(0, 200),
      toast: { message: msg, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  recallFromGLeague: async (playerId) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const userTeam = state.teams[idx];
    const res = recallPlayerFromGLeague(userTeam, playerId);
    if (res.error) {
      set({ toast: { message: res.error, tone: 'error' } });
      return;
    }

    const nextTeams = [...state.teams];
    nextTeams[idx] = res.team;
    const msg = `[G-리그 콜업] ${res.playerName} 선수를 1군 로스터로 콜업했습니다. (NBA 적응 3경기 적용 · §33)`;
    set({
      teams: nextTeams,
      logs: [{ id: `log-gl-call-${Date.now()}`, date: state.currentDate, type: 'system' as const, message: msg }, ...state.logs].slice(0, 200),
      toast: { message: msg, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  setTrainingSlot: async (slotIndex, playerId, focus) => {
    const state = get();
    if (!state.userTeamId) return;
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const player = userTeam.players.find((p) => p.id === playerId);
    if (!player) return;

    const baseDev =
      state.development ??
      createInitialDevelopmentState(userTeam, state.teams, state.schedule, state.currentDate);
    const res = assignTrainingSlot(baseDev, slotIndex, playerId, focus, state.currentDate);
    if (res.error) {
      set({ toast: { message: res.error, tone: 'error' } });
      return;
    }

    set({
      development: res.development,
      toast: { message: `🏋️ 훈련 슬롯 #${slotIndex + 1}에 ${player.name} 집중 훈련이 배정되었습니다.`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  clearTrainingAssignment: async (slotIndex) => {
    const state = get();
    if (!state.development) return;
    const nextDev = clearTrainingSlot(state.development, slotIndex);
    set({
      development: nextDev,
      toast: { message: `훈련 슬롯 #${slotIndex + 1} 배정을 해제했습니다.`, tone: 'info' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  requestWarRoomOffers: async () => {
    const state = get();
    if (!state.userTeamId) return;
    const deadline = getTradeDeadlineDate(state.seasonStartYear);
    const offseasonOpen = `${state.seasonStartYear + 1}-06-25`;
    if (state.currentDate > deadline && state.currentDate < offseasonOpen) {
      set({
        toast: {
          message: `트레이드 데드라인(${deadline})이 마감되었습니다. 웨이버 와이어와 바이아웃 마켓을 활용해 보세요!`,
          tone: 'error',
        },
      });
      return;
    }

    const existingTeamIds = new Set(
      state.inbox
        .filter((m) => m.tradeOffer && m.tradeOffer.status === 'pending')
        .map((m) => m.tradeOffer!.proposingTeamId)
    );
    const res = generateIncomingOffersForUser({
      teams: state.teams,
      userTeamId: state.userTeamId,
      userTradeBlockIds: state.userTradeBlockIds,
      cba: state.cba,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
      excludeTeamIds: existingTeamIds,
      maxOffers: 2,
    });

    const baseMarket =
      state.deadlineMarket ??
      createInitialDeadlineMarketState(
        state.teams,
        state.userTeamId,
        state.season,
        state.currentDate,
        state.seasonStartYear
      );
    const freshRumors = buildDeadlineRumors(
      state.teams,
      state.userTeamId,
      state.currentDate,
      state.seasonStartYear,
      3
    );
    const nextMarket: DeadlineMarketState = {
      ...baseMarket,
      rumors: [...freshRumors, ...baseMarket.rumors].slice(0, 18),
    };

    if (res.offers.length === 0) {
      set({
        deadlineMarket: nextMarket,
        toast: {
          message: '현재 즉시 성사 가능한 CBA 매칭 오퍼가 없습니다. 트레이드 블록에 선수를 올리거나 머신에서 직접 제안해 보세요.',
          tone: 'info',
        },
      });
      return;
    }

    const offerLog: ActivityLog = {
      id: `log-warroom-ping-${Date.now()}`,
      date: state.currentDate,
      type: 'trade',
      message: `[데드라인 워룸] 긴급 전화 탐색 완료 — ${res.offers.map((o) => o.proposingTeamAbbr).join(', ')} 단장으로부터 오퍼 ${res.offers.length}건 도착!`,
    };

    set({
      deadlineMarket: nextMarket,
      inbox: [...res.messages, ...state.inbox].slice(0, 80),
      logs: [offerLog, ...state.logs].slice(0, 200),
      toast: {
        message: `📞 워룸 긴급 탐색 완료! ${res.offers.map((o) => o.proposingTeamAbbr).join(', ')}로부터 오퍼 ${res.offers.length}건이 도착했습니다.`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  toggleWaiverClaim: async (entryId) => {
    const state = get();
    if (!state.userTeamId || !state.deadlineMarket) return;
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    const entry = state.deadlineMarket.waiverWire.find((w) => w.id === entryId);
    if (!userTeam || !entry) return;

    const alreadyClaimed = entry.claimTeamIds.includes(userTeam.id);
    if (!alreadyClaimed) {
      const check = canClaimWaiverPlayer(userTeam, entry, state.cba);
      if (!check.eligible) {
        set({ toast: { message: check.reason ?? '웨이버 클레임 자격이 부족합니다.', tone: 'error' } });
        return;
      }
    }

    const res = toggleUserWaiverClaimOnMarket(state.deadlineMarket, entryId, userTeam.id);
    const log: ActivityLog = {
      id: `log-wclaim-toggle-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: res.claimed
        ? `[웨이버 클레임 신청] ${entry.player.name}(${formatMillions(entry.originalSalary)}) 클레임 제출 (마감일 ${entry.expiresDate})`
        : `[웨이버 클레임 철회] ${entry.player.name} 클레임 신청을 취소했습니다.`,
    };

    set({
      deadlineMarket: res.market,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: res.claimed
          ? `✅ ${entry.player.name} 웨이버 클레임 제출 완료! (${entry.expiresDate} 48시간 만료 시 역성적 우선권으로 판정)`
          : `${entry.player.name} 웨이버 클레임 신청을 취소했습니다.`,
        tone: res.claimed ? 'success' : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  negotiatePlayerBuyout: async (playerId, givebackPctOverride) => {
    const state = get();
    if (!state.userTeamId) return;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return;

    const baseMarket =
      state.deadlineMarket ??
      createInitialDeadlineMarketState(
        state.teams,
        state.userTeamId,
        state.season,
        state.currentDate,
        state.seasonStartYear
      );

    const res = negotiateUserPlayerBuyout({
      team: state.teams[teamIdx],
      playerId,
      market: baseMarket,
      currentDate: state.currentDate,
      givebackPctOverride,
    });
    if (!res.ok) {
      set({ toast: { message: res.error ?? '바이아웃 협상에 실패했습니다.', tone: 'error' } });
      return;
    }

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = res.team;
    const log: ActivityLog = {
      id: `log-buyout-neg-${Date.now()}`,
      date: state.currentDate,
      type: 'waive',
      message: `[바이아웃 합의] ${res.playerName} — ${formatMillions(res.forgivenAmount)} 연봉 반납(데드캡 ${formatMillions(res.deadCapAdded)} 축소) 후 48시간 웨이버 공시`,
    };

    set({
      teams: nextTeams,
      deadlineMarket: res.market,
      userTradeBlockIds: state.userTradeBlockIds.filter((id) => id !== playerId),
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `🤝 ${res.playerName} 바이아웃 합의 완료! 데드캡 ${formatMillions(res.forgivenAmount)} 절감 · 48시간 웨이버 공시`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  signBuyoutPlayer: async (candidateId) => {
    const state = get();
    if (!state.userTeamId || !state.deadlineMarket) return;

    const res = signBuyoutMarketPlayer({
      market: state.deadlineMarket,
      teams: state.teams,
      userTeamId: state.userTeamId,
      candidateId,
      cba: state.cba,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
    });
    if (!res.ok || !res.signedPlayer) {
      set({ toast: { message: res.error ?? '바이아웃 영입에 실패했습니다.', tone: 'error' } });
      return;
    }

    const log: ActivityLog = {
      id: `log-buyout-sign-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `[바이아웃 영입] ${res.signedPlayer.name}(${res.signedPlayer.pos} · OVR ${res.signedPlayer.ovr}) 합류 — 일할 베테랑 미니멈 ${formatMillions(res.proratedSalary ?? 0)}`,
    };

    set({
      teams: res.teams,
      deadlineMarket: res.market,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `🏆 바이아웃 베테랑 ${res.signedPlayer.name} 영입 완료! (${formatMillions(res.proratedSalary ?? 0)})`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  simToTradeDeadline: async (target) => {
    const state = get();
    if (!state.userTeamId) return;
    const deadlineDate = getTradeDeadlineDate(state.seasonStartYear);
    const targetDate =
      target === 'warroom'
        ? state.currentDate < addDaysIso(deadlineDate, -2)
          ? addDaysIso(deadlineDate, -2)
          : deadlineDate
        : addDaysIso(deadlineDate, 2);

    if (state.currentDate >= targetDate) {
      set({
        activeTab: 'trade',
        toast: {
          message:
            target === 'warroom'
              ? `이미 데드라인 구간(${state.currentDate})에 도달해 있습니다.`
              : `이미 바이아웃 시즌(${state.currentDate})에 진입해 있습니다.`,
          tone: 'info',
        },
      });
      return;
    }

    const sim = runSimulationUntil(state, targetDate);
    let nextInbox = sim.inbox;

    // Guarantee fresh incoming offer when landing in War Room so the inbox is immediately actionable
    if (target === 'warroom') {
      const pending = nextInbox.filter((m) => m.tradeOffer && m.tradeOffer.status === 'pending');
      if (pending.length === 0) {
        const burst = generateIncomingOffersForUser({
          teams: sim.teams,
          userTeamId: state.userTeamId,
          userTradeBlockIds: state.userTradeBlockIds,
          cba: state.cba,
          currentDate: targetDate,
          seasonStartYear: state.seasonStartYear,
          maxOffers: 2,
        });
        if (burst.messages.length > 0) {
          nextInbox = [...burst.messages, ...nextInbox].slice(0, 80);
        }
      }
    }

    set({
      currentDate: targetDate,
      gamePhase: sim.gamePhase,
      teams: sim.teams,
      freeAgents: sim.freeAgents,
      schedule: sim.schedule,
      nbaCup: sim.nbaCup,
      allStar: sim.allStar,
      showcaseResults: sim.showcaseResults,
      playerStats: sim.playerStats,
      recentResults: sim.recentResults,
      playoffs: sim.playoffs,
      inbox: nextInbox,
      leagueTrades: sim.leagueTrades,
      scouting: sim.scouting,
      upcomingDraftClass: sim.upcomingDraftClass,
      currentAwards: sim.currentAwards,
      frontOffice: sim.frontOffice,
      lockerRoom: sim.lockerRoom,
      development: sim.development,
      business: sim.business,
      leagueRecords: sim.leagueRecords,
      newsFeed: sim.newsFeed,
      deadlineMarket: sim.deadlineMarket,
      deadlineCountdown: sim.deadlineCountdown,
      rumorBackchannel: sim.rumorBackchannel,
      trainingCampLab: sim.trainingCampLab,
      boardOfGovernors: sim.boardOfGovernors,
      tradeInitialSubTab: target === 'warroom' && sim.deadlineCountdown?.autoTriggeredAtD2 ? 'deadline_live' : null,
      logs: sim.logs,
      activeTab: 'trade',
      toast: {
        message:
          target === 'warroom'
            ? `🔥 트레이드 데드라인 워룸(${targetDate}) 도착! 긴급 오퍼와 셀러 패닉 매물을 확인하세요.`
            : `💼 바이아웃 마켓 시즌(${targetDate}) 개장! 웨이버 와이어와 바이아웃 베테랑을 확인하세요.`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  simToAllStarBreak: async () => {
    const state = get();
    const cal = getSeasonCalendarMeta(state.seasonStartYear);
    if (state.currentDate >= cal.allStarStartDate) {
      const nextAs =
        state.allStar && state.allStar.stage !== 'preview'
          ? state.allStar
          : buildAllStarWeekendState(state.teams, state.playerStats, state.season, state.seasonStartYear, 'selected');
      set({
        allStar: nextAs,
        activeTab: 'allstar',
        toast: { message: `⭐ ${nextAs.year} NBA 올스타 위켄드가 열렸습니다!`, tone: 'info' },
      });
      return;
    }
    const sim = runSimulationUntil(state, cal.allStarStartDate);
    set({
      currentDate: cal.allStarStartDate,
      gamePhase: '올스타 브레이크',
      teams: sim.teams,
      freeAgents: sim.freeAgents,
      schedule: sim.schedule,
      nbaCup: sim.nbaCup,
      allStar: sim.allStar,
      showcaseResults: sim.showcaseResults,
      playerStats: sim.playerStats,
      recentResults: sim.recentResults,
      playoffs: sim.playoffs,
      inbox: sim.inbox,
      leagueTrades: sim.leagueTrades,
      scouting: sim.scouting,
      upcomingDraftClass: sim.upcomingDraftClass,
      currentAwards: sim.currentAwards,
      frontOffice: sim.frontOffice,
      lockerRoom: sim.lockerRoom,
      development: sim.development,
      business: sim.business,
      leagueRecords: sim.leagueRecords,
      newsFeed: sim.newsFeed,
      deadlineMarket: sim.deadlineMarket,
      deadlineCountdown: sim.deadlineCountdown,
      rumorBackchannel: sim.rumorBackchannel,
      trainingCampLab: sim.trainingCampLab,
      boardOfGovernors: sim.boardOfGovernors,
      logs: sim.logs,
      activeTab: 'allstar',
      toast: {
        message: `⭐ ${state.seasonStartYear + 1} NBA 올스타 브레이크(${cal.allStarStartDate}) 도착! 24인 공식 명단이 확정되었습니다.`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  runAllStarThreePointContest: async () => {
    const state = get();
    const base =
      state.allStar && state.allStar.stage !== 'preview'
        ? structuredClone(state.allStar)
        : buildAllStarWeekendState(state.teams, state.playerStats, state.season, state.seasonStartYear, 'selected');
    if (base.threePointContest?.completed) return;

    const contest = simulateThreePointContest(
      state.teams,
      state.playerStats,
      `${state.season}-3pt-${Date.now()}`
    );
    base.threePointContest = contest;
    if (base.dunkContest?.completed && base.stage === 'selected') {
      base.stage = 'saturday_done';
    }
    const log: ActivityLog = {
      id: `log-as-3pt-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `🎯 [${base.year} 올스타 3점슛 컨테스트] ${contest.championName} (${contest.championTeamId}) 우승! (결승 ${contest.contestants[0]?.finalScore ?? 0}점)`,
    };
    set({
      allStar: base,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `🎯 3점슛 컨테스트 우승: ${contest.championName} (${contest.championTeamId})!`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  runAllStarDunkContest: async () => {
    const state = get();
    const base =
      state.allStar && state.allStar.stage !== 'preview'
        ? structuredClone(state.allStar)
        : buildAllStarWeekendState(state.teams, state.playerStats, state.season, state.seasonStartYear, 'selected');
    if (base.dunkContest?.completed) return;

    const contest = simulateDunkContest(state.teams, `${state.season}-dunk-${Date.now()}`);
    base.dunkContest = contest;
    if (base.threePointContest?.completed && base.stage === 'selected') {
      base.stage = 'saturday_done';
    }
    const log: ActivityLog = {
      id: `log-as-dunk-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `🔥 [${base.year} 올스타 슬램덩크 컨테스트] ${contest.championName} (${contest.championTeamId}) 우승! (결승 ${contest.contestants[0]?.finalTotal?.toFixed(1) ?? '0.0'}점)`,
    };
    set({
      allStar: base,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `🔥 슬램덩크 컨테스트 우승: ${contest.championName} (${contest.championTeamId})!`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  runAllStarGame: async () => {
    const state = get();
    const base =
      state.allStar && state.allStar.stage !== 'preview'
        ? structuredClone(state.allStar)
        : buildAllStarWeekendState(state.teams, state.playerStats, state.season, state.seasonStartYear, 'selected');
    if (base.gameResult) return;

    // Ensure Saturday contests have results if user jumps straight to the All-Star Game
    if (!base.threePointContest) {
      base.threePointContest = simulateThreePointContest(state.teams, state.playerStats, `${state.season}-3pt-asg`);
    }
    if (!base.dunkContest) {
      base.dunkContest = simulateDunkContest(state.teams, `${state.season}-dunk-asg`);
    }

    const result = simulateAllStarGame(base, state.teams, `${state.season}-asg-${Date.now()}`);
    base.gameResult = result;
    base.stage = 'complete';

    const recapMail = buildAllStarRecapInbox(base, state.currentDate);
    const log: ActivityLog = {
      id: `log-as-game-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `🏆 [${base.year} NBA 올스타전] ${result.winner === 'East' ? '동부' : '서부'} 승리 (${result.eastScore}-${result.westScore}) · 코비 브라이언트 MVP: ${result.mvp.name} (${result.mvp.pts}득점 ${result.mvp.reb}리바운드 ${result.mvp.ast}어시스트)`,
    };

    set({
      allStar: base,
      inbox: [recapMail, ...state.inbox].slice(0, 80),
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `🏆 올스타전 종료 (${result.eastScore}-${result.westScore}) · MVP ${result.mvp.name} (${result.mvp.pts}점)!`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  advanceDays: async (days) => {
    const state = get();
    const targetDate = addDaysIso(state.currentDate, days);
    const sim = runSimulationUntil(state, targetDate);

    set({
      currentDate: targetDate,
      gamePhase: sim.gamePhase,
      teams: sim.teams,
      freeAgents: sim.freeAgents,
      schedule: sim.schedule,
      nbaCup: sim.nbaCup,
      allStar: sim.allStar,
      showcaseResults: sim.showcaseResults,
      playerStats: sim.playerStats,
      recentResults: sim.recentResults,
      playoffs: sim.playoffs,
      inbox: sim.inbox,
      leagueTrades: sim.leagueTrades,
      scouting: sim.scouting,
      upcomingDraftClass: sim.upcomingDraftClass,
      currentAwards: sim.currentAwards,
      frontOffice: sim.frontOffice,
      lockerRoom: sim.lockerRoom,
      development: sim.development,
      business: sim.business,
      leagueRecords: sim.leagueRecords,
      newsFeed: sim.newsFeed,
      deadlineMarket: sim.deadlineMarket,
      deadlineCountdown: sim.deadlineCountdown,
      rumorBackchannel: sim.rumorBackchannel,
      trainingCampLab: sim.trainingCampLab,
      boardOfGovernors: sim.boardOfGovernors,
      logs: sim.logs,
      toast: {
        message: sim.deadlineD2JustTriggered
          ? `🚨 [2월 데드라인 D-2 자동 경보] ${targetDate} — D-Day 48시간 워룸이 자동 개시되었습니다! 소식함/트레이드 탭을 확인하세요.`
          : sim.incomingOfferCount > 0
            ? `${targetDate} (+${days}일 · 📩 AI 단장 트레이드 오퍼 ${sim.incomingOfferCount}건 도착! 소식함 확인)`
            : sim.scoutingCompletedCount > 0
              ? `${targetDate} (+${days}일 · 📋 스카우팅 리포트 ${sim.scoutingCompletedCount}건 도착! 소식함 확인)`
              : sim.aiTradeCount > 0
                ? `${targetDate} (+${days}일 · 🔥 리그 AI 트레이드 ${sim.aiTradeCount}건 발생! 소식함 확인)`
                : sim.newInboxCount > 0
                  ? `${targetDate} (+${days}일 · 새 소식 ${sim.newInboxCount}통 도착!)`
                  : `${targetDate} (+${days}일 · 내 팀 ${sim.gamesSimulated}경기 진행)`,
        tone:
          sim.deadlineD2JustTriggered ||
          sim.incomingOfferCount > 0 ||
          sim.scoutingCompletedCount > 0 ||
          sim.aiTradeCount > 0
            ? 'success'
            : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  simNextUserGame: async () => {
    const state = get();
    if (!state.userTeamId) return;
    const nextGame = state.schedule.find(
      (g) => !g.played && (g.homeTeamId === state.userTeamId || g.awayTeamId === state.userTeamId)
    );
    if (!nextGame) {
      set({ toast: { message: '정규시즌 일정이 모두 완료되었습니다. 순위표 탭에서 플레이오프를 진행하세요!', tone: 'info' } });
      return;
    }
    const sim = runSimulationUntil(state, nextGame.date);
    set({
      currentDate: nextGame.date,
      gamePhase: sim.gamePhase,
      teams: sim.teams,
      freeAgents: sim.freeAgents,
      schedule: sim.schedule,
      nbaCup: sim.nbaCup,
      allStar: sim.allStar,
      showcaseResults: sim.showcaseResults,
      playerStats: sim.playerStats,
      recentResults: sim.recentResults,
      playoffs: sim.playoffs,
      inbox: sim.inbox,
      leagueTrades: sim.leagueTrades,
      scouting: sim.scouting,
      upcomingDraftClass: sim.upcomingDraftClass,
      currentAwards: sim.currentAwards,
      frontOffice: sim.frontOffice,
      lockerRoom: sim.lockerRoom,
      development: sim.development,
      business: sim.business,
      leagueRecords: sim.leagueRecords,
      newsFeed: sim.newsFeed,
      deadlineMarket: sim.deadlineMarket,
      deadlineCountdown: sim.deadlineCountdown,
      rumorBackchannel: sim.rumorBackchannel,
      trainingCampLab: sim.trainingCampLab,
      boardOfGovernors: sim.boardOfGovernors,
      logs: sim.logs,
      activeBoxScore: sim.latestUserGame,
      toast: {
        message: sim.latestUserGame
          ? `경기 종료: ${sim.latestUserGame.awayTeamId} ${sim.latestUserGame.awayScore} - ${sim.latestUserGame.homeScore} ${sim.latestUserGame.homeTeamId}${sim.deadlineD2JustTriggered ? ' · 🚨 데드라인 D-2 48시간 워룸 자동 발동!' : ''}${sim.scoutingCompletedCount > 0 ? ` · 스카우팅 ${sim.scoutingCompletedCount}건 완료` : ''}${sim.aiTradeCount > 0 ? ` · 리그 트레이드 ${sim.aiTradeCount}건` : ''}`
          : `${nextGame.date} 시뮬레이션 완료`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  startLiveNextGame: async () => {
    const state = get();
    if (!state.userTeamId) return;
    const nextGame = state.schedule.find(
      (g) => !g.played && (g.homeTeamId === state.userTeamId || g.awayTeamId === state.userTeamId)
    );
    if (!nextGame) {
      set({ toast: { message: '진행할 정규시즌/컵 경기가 없습니다. 플레이오프 브래킷을 확인하세요!', tone: 'info' } });
      return;
    }

    // Advance league up to the day BEFORE nextGame so standings, fatigue & NBA Cup state are 100% up-to-date
    let workingState = state;
    const dayBefore = addDaysIso(nextGame.date, -1);
    if (dayBefore >= state.currentDate) {
      const preSim = runSimulationUntil(state, dayBefore);
      set({
        currentDate: dayBefore,
        gamePhase: preSim.gamePhase,
        teams: preSim.teams,
        freeAgents: preSim.freeAgents,
        schedule: preSim.schedule,
        nbaCup: preSim.nbaCup,
        allStar: preSim.allStar,
        showcaseResults: preSim.showcaseResults,
        playerStats: preSim.playerStats,
        recentResults: preSim.recentResults,
        playoffs: preSim.playoffs,
        inbox: preSim.inbox,
        leagueTrades: preSim.leagueTrades,
        scouting: preSim.scouting,
        upcomingDraftClass: preSim.upcomingDraftClass,
        currentAwards: preSim.currentAwards,
        frontOffice: preSim.frontOffice,
        lockerRoom: preSim.lockerRoom,
        development: preSim.development,
        deadlineMarket: preSim.deadlineMarket,
        deadlineCountdown: preSim.deadlineCountdown,
        rumorBackchannel: preSim.rumorBackchannel,
        trainingCampLab: preSim.trainingCampLab,
        boardOfGovernors: preSim.boardOfGovernors,
        logs: preSim.logs,
      });
      workingState = get();
    }

    const refreshedGame =
      workingState.schedule.find((g) => g.id === nextGame.id) ??
      workingState.schedule.find(
        (g) => !g.played && (g.homeTeamId === workingState.userTeamId || g.awayTeamId === workingState.userTeamId)
      );
    if (!refreshedGame) return;

    const homeTeam = workingState.teams.find((t) => t.id === refreshedGame.homeTeamId);
    const awayTeam = workingState.teams.find((t) => t.id === refreshedGame.awayTeamId);
    if (!homeTeam || !awayTeam) return;

    const isCupKnockout =
      refreshedGame.eventType === 'nba_cup_qf' ||
      refreshedGame.eventType === 'nba_cup_sf' ||
      refreshedGame.eventType === 'nba_cup_final';
    const countsForStandings = !refreshedGame.isPreseason && refreshedGame.countsForStandings !== false;

    const lastDateOf = (tid: string) => {
      let last: string | undefined;
      for (const prev of workingState.schedule) {
        if (
          prev.played &&
          !prev.isPreseason &&
          prev.countsForStandings !== false &&
          (prev.homeTeamId === tid || prev.awayTeamId === tid)
        ) {
          if (!last || prev.date > last) last = prev.date;
        }
      }
      return last;
    };

    const liveSession = createLiveMatchSession({
      mode: 'schedule',
      gameId: refreshedGame.id,
      date: refreshedGame.date,
      isPreseason: refreshedGame.isPreseason,
      isPlayoff: isCupKnockout,
      eventType: refreshedGame.eventType,
      eventLabel: refreshedGame.eventLabel,
      countsForStandings,
      homeTeam,
      awayTeam,
      userTeamId: workingState.userTeamId!,
      homeB2B: countsForStandings && isBackToBackDate(lastDateOf(homeTeam.id), refreshedGame.date),
      awayB2B: countsForStandings && isBackToBackDate(lastDateOf(awayTeam.id), refreshedGame.date),
    });

    set({
      liveMatch: liveSession,
      activeBoxScore: null,
    });
  },

  startLivePlayoffGame: (seriesId) => {
    const state = get();
    if (!state.userTeamId || !state.playoffs) return;
    const s = state.playoffs.series.find((x) => x.id === seriesId);
    if (!s || s.winnerId) return;
    if (s.highSeedId !== state.userTeamId && s.lowSeedId !== state.userTeamId) return;

    const gameNum = s.highWins + s.lowWins + 1;
    const highIsHome = s.bestOf === 1 || [1, 2, 5, 7].includes(gameNum);
    const homeTeam = state.teams.find((t) => t.id === (highIsHome ? s.highSeedId : s.lowSeedId));
    const awayTeam = state.teams.find((t) => t.id === (highIsHome ? s.lowSeedId : s.highSeedId));
    if (!homeTeam || !awayTeam) return;

    const isUserHigh = s.highSeedId === state.userTeamId;
    const userSeriesAdj = isUserHigh ? s.highAdjustment : s.lowAdjustment;
    const aiSeriesAdj = isUserHigh ? s.lowAdjustment : s.highAdjustment;
    const userStarCov = (isUserHigh ? s.highStarCoverage : s.lowStarCoverage) ?? 'balanced';
    const userSmallBall = Boolean(isUserHigh ? s.highSmallBallClutch : s.lowSmallBallClutch);
    const userTeamObj = homeTeam.id === state.userTeamId ? homeTeam : awayTeam;
    const oppTeamObj = homeTeam.id === state.userTeamId ? awayTeam : homeTeam;
    const adapt = computeSeriesAdaptationState({
      series: s,
      myTeam: userTeamObj,
      opponent: oppTeamObj,
      isHighSeed: isUserHigh,
      myAdj: userSeriesAdj ?? 'balanced_default',
      oppAdj: aiSeriesAdj ?? 'balanced_default',
      myCoverage: userStarCov,
      mySmallBallClutch: userSmallBall,
    });
    const rawMomentum = s.momentum ?? 0;
    const userMomentum = isUserHigh ? rawMomentum : -rawMomentum;
    const userFatigue = isUserHigh ? (s.highSeriesFatigue ?? 0) : (s.lowSeriesFatigue ?? 0);
    const oppFatigue = isUserHigh ? (s.lowSeriesFatigue ?? 0) : (s.highSeriesFatigue ?? 0);
    const activeBriefing =
      s.userBriefingBoost && s.userBriefingBoost.gameNumber === gameNum
        ? s.userBriefingBoost.note
        : undefined;

    const liveSession = createLiveMatchSession({
      mode: 'playoff',
      gameId: `${s.id}-g${gameNum}`,
      playoffSeriesId: s.id,
      roundLabel: `${s.label} G${gameNum}`,
      eventLabel: `${s.label} · ${gameNum}차전`,
      date: addDaysIso(state.currentDate, 2),
      isPreseason: false,
      isPlayoff: true,
      countsForStandings: false,
      homeTeam,
      awayTeam,
      userTeamId: state.userTeamId,
      initialAdjustment: userSeriesAdj ?? 'balanced_default',
      playoffWarRoom: {
        starCoverage: userStarCov,
        smallBallClutch: userSmallBall,
        warRoomOffBonus: adapt.totalOffDelta,
        warRoomDefBonus: adapt.totalDefDelta,
        seriesMomentum: userMomentum,
        userSeriesFatigue: userFatigue,
        oppSeriesFatigue: oppFatigue,
        briefingNote: activeBriefing,
      },
    });

    set({
      liveMatch: liveSession,
      activeBoxScore: null,
    });
  },

  stepLiveMatch: (possessions = 1) => {
    set((state) => {
      if (!state.liveMatch || state.liveMatch.status === 'finished') return state;
      let next = state.liveMatch;
      for (let i = 0; i < possessions; i++) {
        if (next.status === 'finished') break;
        next = stepLivePossession(next);
        if (next.status === 'quarter_break' || next.status === 'finished') break;
      }
      return { liveMatch: next };
    });
  },

  simLiveQuarter: () => {
    set((state) => {
      if (!state.liveMatch || state.liveMatch.status === 'finished') return state;
      return { liveMatch: simLiveToQuarterEnd(state.liveMatch) };
    });
  },

  finishLiveMatchFast: () => {
    set((state) => {
      if (!state.liveMatch || state.liveMatch.status === 'finished') return state;
      return { liveMatch: simLiveToEnd(state.liveMatch) };
    });
  },

  callUserLiveTimeout: () => {
    const state = get();
    if (!state.liveMatch) return;
    const res = callLiveTimeout(state.liveMatch, state.liveMatch.userTeamId);
    set({
      liveMatch: res.state,
      toast: { message: res.note, tone: res.state.status === 'timeout' ? 'success' : 'error' },
    });
  },

  subUserLivePlayer: (outPlayerId, inPlayerId) => {
    const state = get();
    if (!state.liveMatch) return;
    const res = substituteLivePlayer(state.liveMatch, state.liveMatch.userTeamId, outPlayerId, inPlayerId);
    set({
      liveMatch: res.state,
      toast: { message: res.note, tone: res.ok ? 'info' : 'error' },
    });
  },

  autoSubUserLive: (mode) => {
    set((state) => {
      if (!state.liveMatch) return state;
      return {
        liveMatch: autoSubstituteLineup(state.liveMatch, state.liveMatch.userTeamId, mode),
        toast: {
          message: mode === 'best' ? '베스트 5 클러치 라인업을 투입했습니다!' : '체력 우선 로테이션을 투입했습니다!',
          tone: 'info',
        },
      };
    });
  },

  updateLiveCoaching: (patch) => {
    set((state) => {
      if (!state.liveMatch) return state;
      return { liveMatch: updateLiveUserCoaching(state.liveMatch, patch) };
    });
  },

  applyLiveHalftimeChoice: (choiceId) => {
    set((state) => {
      if (!state.liveMatch) return state;
      const res = applyLiveHalftimeAdjustment(state.liveMatch, choiceId);
      return { liveMatch: res.state, toast: { message: res.note, tone: 'info' } };
    });
  },

  resumeLiveMatch: () => {
    set((state) => {
      if (!state.liveMatch || state.liveMatch.status === 'finished') return state;
      return { liveMatch: { ...state.liveMatch, status: 'playing' } };
    });
  },

  commitLiveMatchResult: async () => {
    const state = get();
    const live = state.liveMatch;
    if (!live || live.status !== 'finished' || live.committed) return;

    const result = liveMatchToGameResult(live);

    if (live.mode === 'schedule') {
      const overrides = new Map<string, GameResult>([[live.gameId, result]]);
      const sim = runSimulationUntil(state, live.date, overrides);
      set({
        currentDate: live.date,
        gamePhase: sim.gamePhase,
        teams: sim.teams,
        freeAgents: sim.freeAgents,
        schedule: sim.schedule,
        nbaCup: sim.nbaCup,
        allStar: sim.allStar,
        showcaseResults: sim.showcaseResults,
        playerStats: sim.playerStats,
        recentResults: sim.recentResults,
        playoffs: sim.playoffs,
        inbox: sim.inbox,
        leagueTrades: sim.leagueTrades,
        scouting: sim.scouting,
      upcomingDraftClass: sim.upcomingDraftClass,
        currentAwards: sim.currentAwards,
        frontOffice: sim.frontOffice,
        lockerRoom: sim.lockerRoom,
        development: sim.development,
        business: sim.business,
        leagueRecords: sim.leagueRecords,
        newsFeed: sim.newsFeed,
        deadlineMarket: sim.deadlineMarket,
        deadlineCountdown: sim.deadlineCountdown,
      rumorBackchannel: sim.rumorBackchannel,
      trainingCampLab: sim.trainingCampLab,
      boardOfGovernors: sim.boardOfGovernors,
        logs: sim.logs,
        liveMatch: null,
        activeBoxScore: result,
        toast: {
          message: `📺 실시간 지휘 경기 확정: ${result.awayTeamId} ${result.awayScore} - ${result.homeScore} ${result.homeTeamId}`,
          tone: 'success',
        },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return;
    }

    // Playoff single-game commit (Phase 36-C: LiveMatch ↔ War Room bidirectional persistence)
    if (live.mode === 'playoff' && state.playoffs && live.playoffSeriesId) {
      const nextPo = structuredClone(state.playoffs);
      const s = nextPo.series.find((x) => x.id === live.playoffSeriesId);
      if (s && !s.winnerId) {
        const gameNum = s.highWins + s.lowWins + 1;
        const needed = s.bestOf === 1 ? 1 : 4;
        const winnerId = result.homeScore > result.awayScore ? result.homeTeamId : result.awayTeamId;
        const isUserHigh = s.highSeedId === state.userTeamId;

        // Sync user's live mid-game tactic changes back to the series
        const finalUserAdj = live.userCoaching.liveAdjustment ?? 'balanced_default';
        const finalUserCov = live.userCoaching.starCoverage ?? 'balanced';
        const finalUserSmallBall = Boolean(live.userCoaching.smallBallClutch);
        if (isUserHigh) {
          s.highAdjustment = finalUserAdj;
          s.highStarCoverage = finalUserCov;
          s.highSmallBallClutch = finalUserSmallBall;
        } else {
          s.lowAdjustment = finalUserAdj;
          s.lowStarCoverage = finalUserCov;
          s.lowSmallBallClutch = finalUserSmallBall;
        }

        const highAdj = s.highAdjustment ?? 'balanced_default';
        const lowAdj = s.lowAdjustment ?? 'balanced_default';
        const highCov = s.highStarCoverage ?? 'balanced';
        const lowCov = s.lowStarCoverage ?? 'balanced';
        const highSmallBall = Boolean(s.highSmallBallClutch);
        const lowSmallBall = Boolean(s.lowSmallBallClutch);

        // Append tactical game history entry
        const entry: import('../types/game').PlayoffGameTacticalLogEntry = {
          gameNumber: gameNum,
          date: live.date,
          homeTeamId: result.homeTeamId,
          awayTeamId: result.awayTeamId,
          homeScore: result.homeScore,
          awayScore: result.awayScore,
          winnerId,
          highAdjustment: highAdj,
          lowAdjustment: lowAdj,
          highStarCoverage: highCov,
          lowStarCoverage: lowCov,
          highSmallBallClutch: highSmallBall,
          lowSmallBallClutch: lowSmallBall,
          counterVerdict: `실시간 지휘 (${getPlayoffAdjustmentMeta(finalUserAdj).shortTitle} · ${getPlayoffStarCoverageMeta(finalUserCov).shortTitle})`,
          highAdaptationDelta: isUserHigh ? (live.userCoaching.warRoomOffBonus ?? 0) : 0,
          lowAdaptationDelta: !isUserHigh ? (live.userCoaching.warRoomOffBonus ?? 0) : 0,
        };
        s.gameHistory = [...(s.gameHistory ?? []), entry];

        // Update cumulative series fatigue & momentum (-100..+100, positive = high seed)
        const highCovLoad = getPlayoffStarCoverageMeta(highCov).fatigueLoad;
        const lowCovLoad = getPlayoffStarCoverageMeta(lowCov).fatigueLoad;
        const highFatigueAdd = Math.max(4, 9 + highCovLoad + (highSmallBall ? 2 : 0));
        const lowFatigueAdd = Math.max(4, 9 + lowCovLoad + (lowSmallBall ? 2 : 0));
        s.highSeriesFatigue = Math.min(100, Math.round((s.highSeriesFatigue ?? 0) + highFatigueAdd));
        s.lowSeriesFatigue = Math.min(100, Math.round((s.lowSeriesFatigue ?? 0) + lowFatigueAdd));

        const margin = Math.abs(result.homeScore - result.awayScore);
        const momSwing = Math.min(34, 18 + Math.round(margin * 0.65));
        const nextMom = (s.momentum ?? 0) + (winnerId === s.highSeedId ? momSwing : -momSwing);
        s.momentum = Math.max(-100, Math.min(100, nextMom));

        if (winnerId === s.highSeedId) s.highWins += 1;
        else s.lowWins += 1;
        s.lastGame = result;
        if (s.highWins >= needed) s.winnerId = s.highSeedId;
        else if (s.lowWins >= needed) s.winnerId = s.lowSeedId;

        // If series continues, AI opponent adapts for the next game
        if (!s.winnerId) {
          const highTeamObj = state.teams.find((t) => t.id === s.highSeedId);
          const lowTeamObj = state.teams.find((t) => t.id === s.lowSeedId);
          if (highTeamObj && lowTeamObj) {
            const aiIsHigh = !isUserHigh;
            const aiTeamObj = aiIsHigh ? highTeamObj : lowTeamObj;
            const userTeamObj = aiIsHigh ? lowTeamObj : highTeamObj;
            const nextAi = chooseAdaptiveAiSeriesAdjustment(
              aiTeamObj,
              userTeamObj,
              s.gameHistory,
              aiIsHigh
            );
            if (aiIsHigh) {
              s.highAdjustment = nextAi.adjustment;
              s.highStarCoverage = nextAi.coverage;
            } else {
              s.lowAdjustment = nextAi.adjustment;
              s.lowStarCoverage = nextAi.coverage;
            }
          }
        }

        // Phase 45: Accumulate official Playoff stats (1R~Finals) & detect live PO milestones
        const poAcc = accumulatePlayoffGameStats(
          nextPo.playerStats,
          nextPo.processedGameIds,
          result,
          s.round
        );
        nextPo.playerStats = poAcc.playerStats;
        nextPo.processedGameIds = poAcc.processedGameIds;

        const poLog: ActivityLog = {
          id: `log-po-live-${Date.now()}`,
          date: live.date,
          type: 'game',
          message: `[플레이오프 실시간 지휘] ${live.roundLabel ?? s.label}: ${result.awayTeamId} ${result.awayScore} - ${result.homeScore} ${result.homeTeamId} (시리즈 ${s.highSeedId} ${s.highWins}-${s.lowWins} ${s.lowSeedId})`,
        };

        const poMed = applyPlayoffMedicalForGames({
          teams: state.teams,
          games: [result],
          userTeamId: state.userTeamId,
          season: state.season,
          injuryFrequency: state.leagueSettings.injuryFrequency,
          userTrainingLv: state.business?.trainingFacilityLevel ?? 2,
          newsFeed: state.newsFeed,
        });

        let nextRecordsLivePo = state.leagueRecords ?? createInitialLeagueRecordsState();
        let nextNewsLivePo = poMed.newsFeed;
        const livePoMilestoneInbox: InboxMessage[] = [];
        const livePoMilestoneLogs: ActivityLog[] = [];
        if (s.round >= 1) {
          const livePoMs = detectMilestoneOvertakesAndNews({
            teams: poMed.teams,
            userTeamId: state.userTeamId,
            careerStats: state.careerStats,
            playerStats: state.playerStats,
            playoffStats: nextPo.playerStats,
            seriesLabel: `${s.label} G${gameNum}`,
            currentAwards: state.currentAwards,
            leagueRecords: nextRecordsLivePo,
            season: state.season,
            date: live.date,
          });
          if (livePoMs.newOvertakes.length > 0) {
            nextRecordsLivePo = livePoMs.leagueRecords;
            nextNewsLivePo = mergeNewsUpdates(nextNewsLivePo, livePoMs.newsBundle);
            livePoMilestoneInbox.push(...livePoMs.newsBundle.inboxMessages);
            livePoMilestoneLogs.push(...livePoMs.logs);
          }
        }

        set({
          currentDate: live.date,
          teams: poMed.teams,
          playoffs: nextPo,
          leagueRecords: nextRecordsLivePo,
          newsFeed: nextNewsLivePo,
          inbox: [...livePoMilestoneInbox, ...poMed.inbox, ...state.inbox].slice(0, 80),
          recentResults: [result, ...state.recentResults].slice(0, 140),
          logs: [...livePoMilestoneLogs, ...poMed.logs, poLog, ...state.logs].slice(0, 200),
          liveMatch: null,
          activeBoxScore: result,
          toast: {
            message: s.winnerId
              ? `🏆 ${s.label} 시리즈 종료! (${s.winnerId} 진출)`
              : `📺 ${live.roundLabel} 종료 — 시리즈 ${s.highSeedId} ${s.highWins}-${s.lowWins} ${s.lowSeedId}`,
            tone: 'success',
          },
        });
        await get().saveToSlot(0, '자동 저장 (AUTO)');
      }
    }
  },

  abortLiveMatch: () => {
    set({
      liveMatch: null,
      toast: { message: '실시간 중계를 종료했습니다. (경기 결과는 반영되지 않았습니다)', tone: 'info' },
    });
  },

  simToRegularSeasonEnd: async () => {
    const state = get();
    const lastReg = [...state.schedule].reverse().find((g) => !g.isPreseason && g.countsForStandings !== false);
    const endDate = lastReg?.date ?? `${state.seasonStartYear + 1}-04-11`;
    const sim = runSimulationUntil(state, endDate);
    set({
      currentDate: endDate,
      gamePhase: sim.gamePhase,
      teams: sim.teams,
      freeAgents: sim.freeAgents,
      schedule: sim.schedule,
      nbaCup: sim.nbaCup,
      allStar: sim.allStar,
      showcaseResults: sim.showcaseResults,
      playerStats: sim.playerStats,
      recentResults: sim.recentResults,
      playoffs: sim.playoffs,
      inbox: sim.inbox,
      leagueTrades: sim.leagueTrades,
      scouting: sim.scouting,
      upcomingDraftClass: sim.upcomingDraftClass,
      currentAwards: sim.currentAwards,
      frontOffice: sim.frontOffice,
      lockerRoom: sim.lockerRoom,
      development: sim.development,
      business: sim.business,
      leagueRecords: sim.leagueRecords,
      newsFeed: sim.newsFeed,
      deadlineMarket: sim.deadlineMarket,
      deadlineCountdown: sim.deadlineCountdown,
      rumorBackchannel: sim.rumorBackchannel,
      trainingCampLab: sim.trainingCampLab,
      boardOfGovernors: sim.boardOfGovernors,
      logs: sim.logs,
      activeTab: 'standings',
      toast: {
        message:
          sim.aiTradeCount > 0
            ? `${state.season} 정규시즌 82경기 완료! (어워드 발표 & AI 트레이드 ${sim.aiTradeCount}건)`
            : `${state.season} 정규시즌 82경기 완료! 어워드 발표 및 플레이오프가 시작됩니다.`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  simPlayoffRound: async () => {
    const state = get();
    if (!state.playoffs) return;
    const nextDate = addDaysIso(state.currentDate, 10);
    const nextPo = advancePlayoffRound(state.playoffs, state.teams, nextDate);

    // Advance scouting & trigger May Chicago Draft Combine during playoffs
    const scoutAdv = advanceScoutingByDate(
      state.scouting,
      state.upcomingDraftClass,
      nextDate,
      nextPo.stage
    );

    const stageLabels: Record<PlayoffState['stage'], string> = {
      playin_1: '플레이인 1차전',
      playin_2: '플레이인 8번 시드 결정전',
      r1: '플레이오프 1라운드',
      r2: '컨퍼런스 세미파이널',
      cf: '컨퍼런스 파이널',
      finals: `${state.seasonStartYear + 1} NBA 파이널`,
      complete: `${state.season} NBA 챔피언 확정!`,
    };

    const champTeam = nextPo.championId ? state.teams.find((t) => t.id === nextPo.championId) : null;
    const logMsg =
      nextPo.stage === 'complete' && champTeam
        ? `🏆 ${champTeam.name} ${state.season} NBA 파이널 우승! (Finals MVP: ${nextPo.finalsMvp?.name ?? '-'}) — 드래프트/오프시즌 탭이 열렸습니다!`
        : `[플레이오프] ${stageLabels[nextPo.stage]} 대진이 확정되었습니다.`;

    let nextHistory = state.seasonHistory;
    let nextCareer = state.careerStats;
    let finalAwards = state.currentAwards;

    if (nextPo.stage === 'complete' && !state.seasonHistory.some((h) => h.season === state.season)) {
      if (!finalAwards) {
        finalAwards = computeSeasonAwards(
          state.teams,
          state.playerStats,
          state.season,
          state.seasonStartYear,
          state.boardOfGovernors?.activeRules.awardMinGamesFullSeason ?? 65
        );
      }
      const finalsSeries = nextPo.series.find((s) => s.round === 4);
      const runnerUpId =
        finalsSeries && nextPo.championId
          ? finalsSeries.highSeedId === nextPo.championId
            ? finalsSeries.lowSeedId
            : finalsSeries.highSeedId
          : null;
      const runnerUpTeam = runnerUpId ? state.teams.find((t) => t.id === runnerUpId) : null;

      const userTeam = state.teams.find((t) => t.id === state.userTeamId);
      let userConfRank = 0;
      if (userTeam) {
        const conf = sortConferenceStandings(state.teams, userTeam.conference);
        userConfRank = conf.findIndex((t) => t.id === userTeam.id) + 1;
      }

      const leaders = computeLeagueStatLeaders(state.teams, state.playerStats, state.seasonStartYear);
      const seasonTrades = state.leagueTrades.filter((tr) => tr.season === state.season).length;

      const cupChampTeam = state.nbaCup?.championId
        ? state.teams.find((t) => t.id === state.nbaCup?.championId)
        : null;

      const histRecord: SeasonHistoryRecord = {
        season: state.season,
        seasonStartYear: state.seasonStartYear,
        championId: nextPo.championId,
        championName: champTeam?.name ?? '-',
        runnerUpId,
        runnerUpName: runnerUpTeam?.name ?? '-',
        finalsMvp: nextPo.finalsMvp,
        userTeamId: state.userTeamId ?? '',
        userRecord: userTeam ? `${userTeam.wins}승 ${userTeam.losses}패` : '-',
        userConfRank,
        awards: finalAwards,
        scoringLeader: leaders.ppg[0] ?? null,
        reboundLeader: leaders.rpg[0] ?? null,
        assistLeader: leaders.apg[0] ?? null,
        tradeCount: seasonTrades,
        cupChampionId: state.nbaCup?.championId ?? null,
        cupChampionName: cupChampTeam?.name,
        cupMvpName: state.nbaCup?.cupMvp?.name,
        allStarWinner: state.allStar?.gameResult?.winner,
        allStarMvpName: state.allStar?.gameResult?.mvp.name,
        allStarMvpTeamId: state.allStar?.gameResult?.mvp.teamId,
        threePointChampName: state.allStar?.threePointContest?.championName ?? undefined,
        dunkChampName: state.allStar?.dunkContest?.championName ?? undefined,
      };

      nextHistory = [histRecord, ...state.seasonHistory];
      nextCareer = mergeSeasonIntoCareerStats(
        state.careerStats,
        state.playerStats,
        state.teams,
        finalAwards,
        nextPo.championId,
        nextPo.finalsMvp,
        state.allStar,
        nextPo.playerStats
      );
    }

    const extraInbox: InboxMessage[] = [
      ...scoutAdv.inboxMessages,
      ...(nextPo.stage === 'complete' && champTeam
        ? [
            {
              id: `msg-champ-${nextDate}`,
              date: nextDate,
              category: 'media' as const,
              senderName: 'NBA 리그 사무국',
              senderRole: 'Commissioner Office',
              subject: `[파이널 결산] ${champTeam.name}, ${state.season} NBA 챔피언 등극!`,
              body:
                `${champTeam.name}가 ${state.season} NBA 파이널 정상에 올랐습니다!\n` +
                `• Finals MVP: ${nextPo.finalsMvp?.name ?? '-'}\n` +
                `• 정규시즌 MVP: ${finalAwards?.mvp ? `${finalAwards.mvp.name} (${finalAwards.mvp.teamId})` : '-'}\n\n` +
                `시즌 기록이 [어워드 & 명예의 전당] 아카이브에 영구 등재되었습니다. 이제 [드래프트 & 오프시즌] 탭에서 로터리 추첨, 비공개 워크아웃, 신인 드래프트를 진행하세요.`,
              read: false,
              requiresAction: false,
              quickLinkTab: 'draft',
              quickLinkLabel: '드래프트 & 스카우팅 이동',
            },
          ]
        : []),
    ];

    const userTeamForPo = state.teams.find((t) => t.id === state.userTeamId);
    const nextFoPo =
      userTeamForPo && state.frontOffice
        ? evaluateFrontOfficeProgress({
            frontOffice: state.frontOffice,
            team: userTeamForPo,
            allTeams: state.teams,
            cba: state.cba,
            nbaCup: state.nbaCup,
            playoffs: nextPo,
            currentDate: nextDate,
          })
        : state.frontOffice;

    let nextRecordsPo = state.leagueRecords ?? createInitialLeagueRecordsState();
    const recordLogsPo: ActivityLog[] = [];
    for (const ser of nextPo.series) {
      if (ser.lastGame) {
        const recRes = updateRecordsFromGameResult({
          state: nextRecordsPo,
          result: ser.lastGame,
          season: state.season,
        });
        nextRecordsPo = recRes.state;
        for (const br of recRes.brokenRecords) {
          recordLogsPo.push({
            id: `log-rec-po-${br.key}-${ser.id}-${Date.now()}`,
            date: nextDate,
            type: 'system',
            message: `🏆 [NBA 플레이오프 신기록!] ${br.holderName} (${br.teamAbbr}) — ${br.title} ${br.value}${br.unitLabel} 달성!`,
          });
        }
      }
    }

    const roundGames: GameResult[] = nextPo.series
      .filter((ser) => ser.lastGame && ser.lastGame.date === nextDate)
      .map((ser) => ser.lastGame!);
    const baseTeamsForRoundMed =
      nextPo.stage === 'complete' && !state.currentAwards && finalAwards
        ? applySeasonAwardsToPlayers(state.teams, finalAwards, state.seasonStartYear)
        : state.teams;
    const roundMed = applyPlayoffMedicalForGames({
      teams: baseTeamsForRoundMed,
      games: roundGames,
      userTeamId: state.userTeamId,
      season: state.season,
      injuryFrequency: state.leagueSettings.injuryFrequency,
      userTrainingLv: state.business?.trainingFacilityLevel ?? 2,
      newsFeed: state.newsFeed,
    });

    let nextNewsPo = roundMed.newsFeed;
    let mintedRingCeremony: DynastyCeremonyPayload | null = null;
    if (nextPo.stage === 'complete' && champTeam) {
      const finalsSeriesPo = nextPo.series.find((s) => s.round === 4);
      const runnerUpIdPo =
        finalsSeriesPo && nextPo.championId
          ? finalsSeriesPo.highSeedId === nextPo.championId
            ? finalsSeriesPo.lowSeedId
            : finalsSeriesPo.highSeedId
          : null;
      const runnerUpPo = roundMed.teams.find((t) => t.id === runnerUpIdPo) ?? champTeam;
      const seriesScoreStr = finalsSeriesPo
        ? `${Math.max(finalsSeriesPo.highWins, finalsSeriesPo.lowWins)}-${Math.min(finalsSeriesPo.highWins, finalsSeriesPo.lowWins)}`
        : '4-2';
      const champNews = generatePlayoffChampionNews({
        season: state.season,
        date: nextDate,
        champion: champTeam,
        runnerUp: runnerUpPo,
        finalsMvpName: nextPo.finalsMvp?.name ?? champTeam.players[0]?.name ?? champTeam.abbr,
        seriesScore: seriesScoreStr,
      });
      nextNewsPo = mergeNewsUpdates(nextNewsPo, champNews);

      if (champTeam.id === state.userTeamId) {
        const existingUserRings = state.seasonHistory.filter((h) => h.championId === state.userTeamId).length;
        const ringArtifact = createChampionshipRingArtifact({
          team: champTeam,
          season: state.season,
          runnerUpName: runnerUpPo.name,
          seriesScore: seriesScoreStr,
          finalsMvpName: nextPo.finalsMvp?.name ?? champTeam.players[0]?.name ?? champTeam.abbr,
          finalsMvpStats: nextPo.finalsMvp
            ? `Finals MVP · ${nextPo.finalsMvp.ppg} PPG · ${nextPo.finalsMvp.rpg} RPG · ${nextPo.finalsMvp.apg} APG`
            : 'Finals MVP · 우승 주역',
          existingUserRings,
        });
        nextRecordsPo = {
          ...nextRecordsPo,
          championshipRings: [ringArtifact, ...(nextRecordsPo.championshipRings ?? [])].slice(0, 24),
        };
        mintedRingCeremony = buildRingNightCeremony({
          ring: ringArtifact,
          team: champTeam,
          currentDate: nextDate,
        });
      }

      // Phase 43 + 45: 파이널 우승·FMVP·커리어·PO 통산 아카이빙 직후 GOAT/정규/PO 역전 속보 기사 발행
      const poMilestoneRes = detectMilestoneOvertakesAndNews({
        teams: roundMed.teams,
        userTeamId: state.userTeamId,
        careerStats: nextCareer,
        playerStats: {}, // 시즌 기록이 이미 nextCareer에 합산 완료됨
        playoffStats: null, // PO 기록도 이미 nextCareer에 합산 완료됨 (이중 합산 방지)
        seriesLabel: `${state.seasonStartYear + 1} NBA FINALS`,
        currentAwards: null,
        leagueRecords: nextRecordsPo,
        season: state.season,
        date: nextDate,
      });
      if (poMilestoneRes.newOvertakes.length > 0) {
        nextRecordsPo = poMilestoneRes.leagueRecords;
        nextNewsPo = mergeNewsUpdates(nextNewsPo, poMilestoneRes.newsBundle);
        if (poMilestoneRes.newsBundle.inboxMessages.length > 0) {
          roundMed.inbox.unshift(...poMilestoneRes.newsBundle.inboxMessages);
        }
        if (poMilestoneRes.logs.length > 0) {
          roundMed.logs.unshift(...poMilestoneRes.logs);
        }
      }
    } else if (
      nextPo.playerStats &&
      Object.keys(nextPo.playerStats).length > 0 &&
      (state.playoffs.stage === 'r1' || state.playoffs.stage === 'r2' || state.playoffs.stage === 'cf')
    ) {
      // Phase 45: 1R / 2R / CF 라운드 종료 직후 실시간 플레이오프 통산기록 역전 속보 기사 발행!
      const roundLabelMap: Record<string, string> = {
        r1: '플레이오프 1라운드',
        r2: '컨퍼런스 세미파이널',
        cf: '컨퍼런스 파이널',
      };
      const midPoMilestoneRes = detectMilestoneOvertakesAndNews({
        teams: roundMed.teams,
        userTeamId: state.userTeamId,
        careerStats: nextCareer,
        playerStats: state.playerStats,
        playoffStats: nextPo.playerStats,
        seriesLabel: roundLabelMap[state.playoffs.stage] ?? '플레이오프',
        currentAwards: finalAwards,
        leagueRecords: nextRecordsPo,
        season: state.season,
        date: nextDate,
      });
      if (midPoMilestoneRes.newOvertakes.length > 0) {
        nextRecordsPo = midPoMilestoneRes.leagueRecords;
        nextNewsPo = mergeNewsUpdates(nextNewsPo, midPoMilestoneRes.newsBundle);
        if (midPoMilestoneRes.newsBundle.inboxMessages.length > 0) {
          roundMed.inbox.unshift(...midPoMilestoneRes.newsBundle.inboxMessages);
        }
        if (midPoMilestoneRes.logs.length > 0) {
          roundMed.logs.unshift(...midPoMilestoneRes.logs);
        }
      }
    }

    set({
      currentDate: nextDate,
      gamePhase: nextPo.stage === 'complete' ? '오프시즌' : '플레이오프',
      teams: roundMed.teams,
      playoffs: nextPo,
      scouting: scoutAdv.scouting,
      upcomingDraftClass: scoutAdv.updatedProspects ?? state.upcomingDraftClass,
      currentAwards: finalAwards,
      seasonHistory: nextHistory,
      careerStats: nextCareer,
      frontOffice: nextFoPo,
      leagueRecords: nextRecordsPo,
      newsFeed: nextNewsPo,
      ...(mintedRingCeremony ? { activeCeremony: mintedRingCeremony } : {}),
      inbox: [...roundMed.inbox, ...extraInbox, ...state.inbox].slice(0, 80),
      logs: [
        ...roundMed.logs,
        ...recordLogsPo,
        ...scoutAdv.logs,
        { id: `log-po-${Date.now()}`, date: nextDate, type: 'system' as const, message: logMsg },
        ...state.logs,
      ].slice(0, 200),
      toast: {
        message: scoutAdv.combineJustUnlocked
          ? `${logMsg} · 📏 시카고 드래프트 컴바인 측정치 공개!`
          : logMsg,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  startDraftLottery: async () => {
    const state = get();
    const draftYear = state.seasonStartYear + 1;
    const off = runDraftLottery(state.teams, draftYear, state.upcomingDraftClass, {
      playoffs: state.playoffs,
      lotteryWeightsMode: state.boardOfGovernors?.activeRules.lotteryWeightsMode ?? 'standard_2026',
    });

    // Phase 25: 해소된 해당 연도 의무 정리 + 보호 발동 이월 의무 팀 데이터에 영구 반영
    const resolvedIds = state.teams.flatMap((t) =>
      (t.picks.obligations ?? []).filter((o) => o.year === draftYear).map((o) => o.id)
    );
    const nextTeams = applyRolloverObligationsToTeams(
      state.teams,
      off.rolloverObligations ?? [],
      resolvedIds
    );

    if (state.userTeamId && off.pickSlots[0]?.ownerTeamId === state.userTeamId) {
      off.activeTradeOffers = generateAiTradeDownOffers({
        teams: nextTeams,
        userTeamId: state.userTeamId,
        offseason: off,
        cba: state.cba,
        seasonStartYear: state.seasonStartYear,
      });
    }

    const slot1 = off.pickSlots[0];
    const top1 = nextTeams.find((t) => t.id === slot1.ownerTeamId)?.name ?? slot1.ownerTeamId;
    const userPicks = off.pickSlots
      .filter((s) => s.ownerTeamId === state.userTeamId)
      .map((s) => `${s.round}R #${s.pickNumber}`);
    const playInLoserAbbrs = (off.lotteryBoard ?? [])
      .filter((b) => b.source === 'playin_loser')
      .map((b) => b.teamAbbr);
    const log: ActivityLog = {
      id: `log-lotto-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `[${draftYear} 로터리 결과] 전체 1순위: ${top1}${slot1.viaNote ? ` (${slot1.viaNote})` : ''}!${playInLoserAbbrs.length > 0 ? ` · 플레이인 탈락 로터리 편입(#11~#14): ${playInLoserAbbrs.join(', ')}` : ''} · 내 보유 픽: ${userPicks.join(', ') || '없음 (트레이드 업 가능)'}`,
    };
    const miracleLogs: ActivityLog[] = off.playInLotteryMiracleNote
      ? [
          {
            id: `log-lotto-miracle-${Date.now()}`,
            date: state.currentDate,
            type: 'system',
            message: off.playInLotteryMiracleNote,
          },
        ]
      : [];
    const resolutionActivityLogs: ActivityLog[] = (off.pickResolutionLogs ?? []).map((msg, idx) => ({
      id: `log-pick-res-${draftYear}-${idx}-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: msg,
    }));
    set({
      teams: nextTeams,
      offseason: off,
      logs: [...miracleLogs, log, ...resolutionActivityLogs, ...state.logs].slice(0, 200),
      toast: {
        message: off.playInLotteryMiracleNote
          ? `${draftYear} 로터리 1순위: ${top1}! ${off.playInLotteryMiracleNote}`
          : `${draftYear} 로터리 1순위: ${top1}! (총 60픽 · 내 보유 픽 ${userPicks.length}장)`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  draftProspectForUser: async (prospectId, contractType, waiveTwoWayPlayerId) => {
    const state = get();
    if (!state.offseason || state.offseason.stage !== 'draft') return;
    const pickNoBefore = (state.offseason.currentPickIdx ?? 0) + 1;
    const pickedProspect = state.offseason.availableProspects.find((p) => p.id === prospectId);
    const res = executeSingleDraftPick(state.teams, state.offseason, prospectId, state.cba, {
      userTeamId: state.userTeamId,
      contractType,
      waiveTwoWayPlayerId,
      seasonStartYear: state.seasonStartYear,
      refreshTradeOffers: true,
    });
    let nextNews = state.newsFeed;
    const userTeamObj = res.teams.find((t) => t.id === state.userTeamId);
    if (pickNoBefore <= 3 && pickedProspect && userTeamObj) {
      nextNews = mergeNewsUpdates(
        nextNews,
        generateDraftTopPickNews({
          season: state.season,
          date: state.currentDate,
          pickNo: pickNoBefore,
          team: userTeamObj,
          prospectName: pickedProspect.name,
          pos: pickedProspect.pos,
          school: pickedProspect.origin,
          ovr: pickedProspect.ovr,
          pot: pickedProspect.potential,
        })
      );
    }
    set({
      teams: res.teams,
      offseason: res.offseason,
      newsFeed: nextNews,
      logs: [{ id: `log-dp-${Date.now()}`, date: state.currentDate, type: 'signing' as const, message: res.log }, ...state.logs].slice(0, 200),
      toast: { message: res.log, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  simToNextUserDraftPick: async () => {
    const state = get();
    if (!state.offseason || state.offseason.stage !== 'draft') return;
    let teams = state.teams;
    let off = state.offseason;
    let nextNews = state.newsFeed;
    const newLogs: ActivityLog[] = [];
    const newDraftTrades: LeagueTradeRecord[] = [];

    while (
      off.stage === 'draft' &&
      (off.pickSlots[off.currentPickIdx]?.ownerTeamId ?? off.draftOrder[off.currentPickIdx]) !== state.userTeamId
    ) {
      // Phase 28: AI 구단 온더클락 직전 실시간 AI-to-AI 픽 트레이드업 판정
      const aiTr = maybeRunAiToAiDraftTrade({
        teams,
        userTeamId: state.userTeamId,
        offseason: off,
        cba: state.cba,
        date: state.currentDate,
        season: state.season,
        seasonStartYear: state.seasonStartYear,
      });
      if (aiTr.traded && aiTr.record && aiTr.buyerTeam && aiTr.sellerTeam) {
        teams = aiTr.teams;
        off = aiTr.offseason;
        newDraftTrades.unshift(aiTr.record);
        if (aiTr.logMessage) {
          newLogs.unshift({
            id: `log-dtr-ai-${aiTr.record.id}`,
            date: state.currentDate,
            type: 'trade',
            message: aiTr.logMessage,
          });
        }
        nextNews = mergeNewsUpdates(
          nextNews,
          generateDraftNightAiTradeNews({
            season: state.season,
            date: state.currentDate,
            draftYear: off.draftYear,
            pickNumber: off.currentPickIdx + 1,
            buyerTeam: aiTr.buyerTeam,
            sellerTeam: aiTr.sellerTeam,
            buyerReceives: aiTr.buyerReceives ?? [],
            sellerReceives: aiTr.sellerReceives ?? [],
            targetHint: aiTr.targetHint,
          })
        );
      }

      const pickNoBefore = off.currentPickIdx + 1;
      const ownerIdBefore = off.pickSlots[off.currentPickIdx]?.ownerTeamId ?? off.draftOrder[off.currentPickIdx];
      const prevCount = off.selections.length;
      const res = executeSingleDraftPick(teams, off, null, state.cba, {
        userTeamId: state.userTeamId,
        seasonStartYear: state.seasonStartYear,
        refreshTradeOffers: false,
      });
      teams = res.teams;
      off = res.offseason;
      if (pickNoBefore <= 3 && off.selections.length > prevCount) {
        const latestRec = off.selections[off.selections.length - 1];
        const pickingTeam = teams.find((t) => t.id === ownerIdBefore);
        if (latestRec && pickingTeam) {
          nextNews = mergeNewsUpdates(
            nextNews,
            generateDraftTopPickNews({
              season: state.season,
              date: state.currentDate,
              pickNo: pickNoBefore,
              team: pickingTeam,
              prospectName: latestRec.prospect.name,
              pos: latestRec.prospect.pos,
              school: latestRec.prospect.origin,
              ovr: latestRec.prospect.ovr,
              pot: latestRec.prospect.potential,
            })
          );
        }
      }
      newLogs.unshift({
        id: `log-dp-${off.currentPickIdx}-${Date.now()}`,
        date: state.currentDate,
        type: 'system',
        message: res.log,
      });
    }

    if (off.stage === 'draft' && state.userTeamId && off.pickSlots[off.currentPickIdx]?.ownerTeamId === state.userTeamId) {
      off = {
        ...off,
        activeTradeOffers: generateAiTradeDownOffers({
          teams,
          userTeamId: state.userTeamId,
          offseason: off,
          cba: state.cba,
          seasonStartYear: state.seasonStartYear,
        }),
      };
    }

    const curSlot = off.pickSlots[off.currentPickIdx];
    const offerNote =
      off.activeTradeOffers.length > 0 ? ` · 📩 AI 트레이드 다운 오퍼 ${off.activeTradeOffers.length}건 도착!` : '';
    const aiTradeNote =
      newDraftTrades.length > 0 ? ` · ⚡ AI 당일 픽 트레이드 ${newDraftTrades.length}건 성사!` : '';

    set({
      teams,
      offseason: off,
      newsFeed: nextNews,
      leagueTrades: [...newDraftTrades, ...state.leagueTrades].slice(0, 120),
      logs: [...newLogs, ...state.logs].slice(0, 200),
      toast: {
        message:
          off.stage === 'draft' && curSlot
            ? `내 팀 지명 차례입니다! (${curSlot.round}R #${curSlot.pickNumber})${offerNote}${aiTradeNote}`
            : `${off.draftYear} NBA 1·2라운드 60픽 완료! 언드래프트 투웨이 영입 단계가 열렸습니다.${aiTradeNote}`,
        tone: 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  simCurrentRound: async () => {
    const state = get();
    if (!state.offseason || state.offseason.stage !== 'draft') return;
    let teams = state.teams;
    let off = state.offseason;
    let nextNews = state.newsFeed;
    const startRound = off.pickSlots[off.currentPickIdx]?.round ?? 1;
    const targetEndIdx = startRound === 1 ? 30 : off.pickSlots.length || 60;
    const newLogs: ActivityLog[] = [];
    const newDraftTrades: LeagueTradeRecord[] = [];

    while (off.stage === 'draft' && off.currentPickIdx < targetEndIdx) {
      const ownerBefore = off.pickSlots[off.currentPickIdx]?.ownerTeamId ?? off.draftOrder[off.currentPickIdx];
      if (ownerBefore !== state.userTeamId) {
        const aiTr = maybeRunAiToAiDraftTrade({
          teams,
          userTeamId: state.userTeamId,
          offseason: off,
          cba: state.cba,
          date: state.currentDate,
          season: state.season,
          seasonStartYear: state.seasonStartYear,
        });
        if (aiTr.traded && aiTr.record && aiTr.buyerTeam && aiTr.sellerTeam) {
          teams = aiTr.teams;
          off = aiTr.offseason;
          newDraftTrades.unshift(aiTr.record);
          if (aiTr.logMessage) {
            newLogs.unshift({
              id: `log-dtr-ai-${aiTr.record.id}`,
              date: state.currentDate,
              type: 'trade',
              message: aiTr.logMessage,
            });
          }
          nextNews = mergeNewsUpdates(
            nextNews,
            generateDraftNightAiTradeNews({
              season: state.season,
              date: state.currentDate,
              draftYear: off.draftYear,
              pickNumber: off.currentPickIdx + 1,
              buyerTeam: aiTr.buyerTeam,
              sellerTeam: aiTr.sellerTeam,
              buyerReceives: aiTr.buyerReceives ?? [],
              sellerReceives: aiTr.sellerReceives ?? [],
              targetHint: aiTr.targetHint,
            })
          );
        }
      }

      const pickNoBefore = off.currentPickIdx + 1;
      const ownerIdAfterTrade = off.pickSlots[off.currentPickIdx]?.ownerTeamId ?? off.draftOrder[off.currentPickIdx];
      const prevCount = off.selections.length;
      const res = executeSingleDraftPick(teams, off, null, state.cba, {
        userTeamId: state.userTeamId,
        seasonStartYear: state.seasonStartYear,
        refreshTradeOffers: false,
      });
      teams = res.teams;
      off = res.offseason;
      if (pickNoBefore <= 3 && off.selections.length > prevCount) {
        const latestRec = off.selections[off.selections.length - 1];
        const pickingTeam = teams.find((t) => t.id === ownerIdAfterTrade);
        if (latestRec && pickingTeam) {
          nextNews = mergeNewsUpdates(
            nextNews,
            generateDraftTopPickNews({
              season: state.season,
              date: state.currentDate,
              pickNo: pickNoBefore,
              team: pickingTeam,
              prospectName: latestRec.prospect.name,
              pos: latestRec.prospect.pos,
              school: latestRec.prospect.origin,
              ovr: latestRec.prospect.ovr,
              pot: latestRec.prospect.potential,
            })
          );
        }
      }
      newLogs.unshift({
        id: `log-dp-r${startRound}-${off.currentPickIdx}-${Date.now()}`,
        date: state.currentDate,
        type: 'system',
        message: res.log,
      });
    }

    if (off.stage === 'draft' && state.userTeamId && off.pickSlots[off.currentPickIdx]?.ownerTeamId === state.userTeamId) {
      off = {
        ...off,
        activeTradeOffers: generateAiTradeDownOffers({
          teams,
          userTeamId: state.userTeamId,
          offseason: off,
          cba: state.cba,
          seasonStartYear: state.seasonStartYear,
        }),
      };
    }

    const aiTradeNote =
      newDraftTrades.length > 0 ? ` (⚡ AI 당일 트레이드 ${newDraftTrades.length}건 성사!)` : '';

    set({
      teams,
      offseason: off,
      newsFeed: nextNews,
      leagueTrades: [...newDraftTrades, ...state.leagueTrades].slice(0, 120),
      logs: [...newLogs, ...state.logs].slice(0, 200),
      toast: {
        message:
          startRound === 1
            ? `${off.draftYear} 1라운드(30픽) 완료!${aiTradeNote} 이제 2라운드(31~60픽)가 시작됩니다.`
            : `${off.draftYear} 2라운드(60픽) 완료! 언드래프트 투웨이 영입 및 6/29 옵션 마감을 진행하세요.`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  simRestOfDraft: async () => {
    const state = get();
    if (!state.offseason || state.offseason.stage !== 'draft') return;
    let teams = state.teams;
    let off = state.offseason;
    let nextNews = state.newsFeed;
    const newLogs: ActivityLog[] = [];
    const newDraftTrades: LeagueTradeRecord[] = [];

    while (off.stage === 'draft') {
      const ownerBefore = off.pickSlots[off.currentPickIdx]?.ownerTeamId ?? off.draftOrder[off.currentPickIdx];
      if (ownerBefore !== state.userTeamId) {
        const aiTr = maybeRunAiToAiDraftTrade({
          teams,
          userTeamId: state.userTeamId,
          offseason: off,
          cba: state.cba,
          date: state.currentDate,
          season: state.season,
          seasonStartYear: state.seasonStartYear,
        });
        if (aiTr.traded && aiTr.record && aiTr.buyerTeam && aiTr.sellerTeam) {
          teams = aiTr.teams;
          off = aiTr.offseason;
          newDraftTrades.unshift(aiTr.record);
          if (aiTr.logMessage) {
            newLogs.unshift({
              id: `log-dtr-ai-${aiTr.record.id}`,
              date: state.currentDate,
              type: 'trade',
              message: aiTr.logMessage,
            });
          }
          nextNews = mergeNewsUpdates(
            nextNews,
            generateDraftNightAiTradeNews({
              season: state.season,
              date: state.currentDate,
              draftYear: off.draftYear,
              pickNumber: off.currentPickIdx + 1,
              buyerTeam: aiTr.buyerTeam,
              sellerTeam: aiTr.sellerTeam,
              buyerReceives: aiTr.buyerReceives ?? [],
              sellerReceives: aiTr.sellerReceives ?? [],
              targetHint: aiTr.targetHint,
            })
          );
        }
      }

      const res = executeSingleDraftPick(teams, off, null, state.cba, {
        userTeamId: state.userTeamId,
        seasonStartYear: state.seasonStartYear,
        refreshTradeOffers: false,
      });
      teams = res.teams;
      off = res.offseason;
      newLogs.unshift({
        id: `log-dp-${off.currentPickIdx}-${Date.now()}`,
        date: state.currentDate,
        type: 'system',
        message: res.log,
      });
    }

    const aiTradeNote =
      newDraftTrades.length > 0 ? ` (⚡ AI 당일 트레이드 ${newDraftTrades.length}건 성사!)` : '';

    set({
      teams,
      offseason: off,
      newsFeed: nextNews,
      leagueTrades: [...newDraftTrades, ...state.leagueTrades].slice(0, 120),
      logs: [...newLogs, ...state.logs].slice(0, 200),
      toast: {
        message: `${off.draftYear} NBA 1·2라운드 드래프트(60픽) 완료!${aiTradeNote} 6/29 옵션·QO 마감 후 7/1 FA 시장을 개막하세요.`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  executeDraftNightTrade: async (proposal, options) => {
    const state = get();
    if (!state.userTeamId || !state.offseason || state.offseason.stage !== 'draft') return false;

    const cbaCheck = validateDraftNightTrade({
      teams: state.teams,
      userTeamId: state.userTeamId,
      offseason: state.offseason,
      proposal,
      cba: state.cba,
      seasonStartYear: state.seasonStartYear,
    });
    if (!cbaCheck.valid) {
      set({ toast: { message: cbaCheck.reasons[0] ?? '드래프트 당일 트레이드 CBA 규정에 위배됩니다.', tone: 'error' } });
      return false;
    }

    if (!options?.agreedFromDialogue) {
      const aiEval = evaluateDraftNightTradeAI({
        teams: state.teams,
        userTeamId: state.userTeamId,
        offseason: state.offseason,
        proposal,
        seasonStartYear: state.seasonStartYear,
      });
      if (!aiEval.accepted) {
        set({ toast: { message: aiEval.comment, tone: 'error' } });
        return false;
      }
    }

    const applied = applyDraftNightTrade({
      teams: state.teams,
      userTeamId: state.userTeamId,
      offseason: state.offseason,
      proposal,
      cba: state.cba,
      date: state.currentDate,
      season: state.season,
      seasonStartYear: state.seasonStartYear,
    });

    const movedUserIds = new Set(proposal.userGivePlayerIds);
    const log: ActivityLog = {
      id: `log-dtr-${Date.now()}`,
      date: state.currentDate,
      type: 'trade',
      message: applied.record.headline,
    };

    set({
      teams: applied.teams,
      offseason: applied.offseason,
      leagueTrades: [applied.record, ...state.leagueTrades].slice(0, 120),
      userTradeBlockIds: state.userTradeBlockIds.filter((id) => !movedUserIds.has(id)),
      inbox: [applied.inboxMessage, ...state.inbox].slice(0, 80),
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `${applied.record.headline}!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  acceptDraftTradeDownOffer: async (offerId) => {
    const state = get();
    if (!state.userTeamId || !state.offseason || state.offseason.stage !== 'draft') return;
    const offer = state.offseason.activeTradeOffers.find((o) => o.id === offerId);
    if (!offer) return;

    const proposal: DraftNightTradeProposal = {
      partnerTeamId: offer.proposingTeamId,
      userGivePickNumbers: [offer.pickNumber],
      partnerGivePickNumbers: [offer.targetPickOffered, ...offer.extraPickNumbers],
      userGiveFuturePicks: [],
      partnerGiveFuturePicks: offer.extraFuturePicks,
      userGivePlayerIds: [],
      partnerGivePlayerIds: offer.extraPlayerIds,
    };

    const cbaCheck = validateDraftNightTrade({
      teams: state.teams,
      userTeamId: state.userTeamId,
      offseason: state.offseason,
      proposal,
      cba: state.cba,
      seasonStartYear: state.seasonStartYear,
    });
    if (!cbaCheck.valid) {
      set({ toast: { message: cbaCheck.reasons[0] ?? '오퍼 실행 조건이 변경되었습니다.', tone: 'error' } });
      return;
    }

    const applied = applyDraftNightTrade({
      teams: state.teams,
      userTeamId: state.userTeamId,
      offseason: state.offseason,
      proposal,
      cba: state.cba,
      date: state.currentDate,
      season: state.season,
      seasonStartYear: state.seasonStartYear,
    });

    const log: ActivityLog = {
      id: `log-dtr-down-${Date.now()}`,
      date: state.currentDate,
      type: 'trade',
      message: `${applied.record.headline} (${offer.proposingTeamAbbr} 오퍼 수락)`,
    };

    set({
      teams: applied.teams,
      offseason: applied.offseason,
      leagueTrades: [applied.record, ...state.leagueTrades].slice(0, 120),
      inbox: [applied.inboxMessage, ...state.inbox].slice(0, 80),
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `트레이드 다운 성사! #${offer.pickNumber} → #${offer.targetPickOffered} (+추가 픽 확보)`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  dismissDraftTradeDownOffer: (offerId) => {
    const state = get();
    if (!state.offseason) return;
    set({
      offseason: {
        ...state.offseason,
        activeTradeOffers: state.offseason.activeTradeOffers.filter((o) => o.id !== offerId),
      },
    });
  },

  counterDraftTradeDownOffer: (offerId) => {
    const state = get();
    if (!state.userTeamId || !state.offseason || state.offseason.stage !== 'draft') {
      return { improved: false, summary: '드래프트 진행 중이 아닙니다.', gmQuote: '' };
    }
    const targetOffer = state.offseason.activeTradeOffers.find((o) => o.id === offerId);
    if (!targetOffer) {
      return { improved: false, summary: '오퍼를 찾을 수 없습니다.', gmQuote: '' };
    }
    const res = generateDraftTradeDownCounterOffer({
      teams: state.teams,
      userTeamId: state.userTeamId,
      offseason: state.offseason,
      offer: targetOffer,
      cba: state.cba,
      seasonStartYear: state.seasonStartYear,
    });
    const nextOffers = state.offseason.activeTradeOffers.map((o) =>
      o.id === offerId ? res.offer : o
    );
    set({
      offseason: {
        ...state.offseason,
        activeTradeOffers: nextOffers,
      },
      toast: {
        message: res.improved
          ? `🛡️ ${targetOffer.proposingTeamAbbr} GM이 보호 조건 역제안을 수용했습니다! (${res.summary})`
          : `${targetOffer.proposingTeamAbbr} GM: 추가 양보 불가 (최종 한도)`,
        tone: res.improved ? 'success' : 'info',
      },
    });
    return { improved: res.improved, summary: res.summary, gmQuote: res.gmQuote };
  },

  signUndraftedTwoWay: async (prospectId, waiveTwoWayPlayerId) => {
    const state = get();
    if (!state.userTeamId || !state.offseason) return;
    if (state.offseason.stage !== 'udfa_tw' && state.offseason.stage !== 'ready_next_season') return;

    const prospect = state.offseason.availableProspects.find((p) => p.id === prospectId);
    if (!prospect) return;

    const nextTeams = structuredClone(state.teams);
    const team = nextTeams.find((t) => t.id === state.userTeamId);
    if (!team) return;

    const tw = team.players.filter((p) => p.isTwoWay);
    if (tw.length >= 3) {
      if (!waiveTwoWayPlayerId || !tw.some((p) => p.id === waiveTwoWayPlayerId)) {
        set({
          toast: {
            message: '투웨이 슬롯(3/3)이 가득 찼습니다. 교체 방출할 기존 투웨이 선수를 선택해 주세요.',
            tone: 'error',
          },
        });
        return;
      }
      team.players = team.players.filter((p) => p.id !== waiveTwoWayPlayerId);
    }

    const rawRookie = prospectToPlayer(
      prospect,
      team.abbr,
      0,
      state.offseason.draftYear,
      state.cba.twoWaySalary,
      'two_way'
    );
    const { player: rookie } = applyCollisionFreeJerseyNumber({
      player: rawRookie,
      teamId: team.id,
      existingRoster: team.players,
      leagueRecords: state.leagueRecords,
    });
    team.players.push(rookie);
    team.teamOvr = computeTeamOvr(team.players);

    const nextOff: OffseasonState = {
      ...state.offseason,
      availableProspects: state.offseason.availableProspects.filter((p) => p.id !== prospectId),
      udfaSignedIds: [...state.offseason.udfaSignedIds, prospectId],
    };

    const log: ActivityLog = {
      id: `log-udfa-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `[UDFA 투웨이 영입] ${team.abbr} — 언드래프트 신인 #${rookie.jerseyNumber} ${prospect.name} (${prospect.pos}) 투웨이 계약 체결`,
    };

    set({
      teams: nextTeams,
      offseason: nextOff,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `${prospect.name} 선수를 투웨이 계약으로 영입했습니다!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  finishUdfaAndReadyNextSeason: async () => {
    const state = get();
    if (!state.offseason) return;
    set({
      offseason: { ...state.offseason, stage: 'ready_next_season' },
      toast: { message: '언드래프트 신인 영입을 마감했습니다. 이제 7월 1일 FA 시장을 개막하세요!', tone: 'info' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  enterFreeAgencyPhase: async () => {
    const state = get();
    if (state.freeAgency) {
      set({ activeTab: 'fa' });
      return;
    }

    const nextStartYear = state.seasonStartYear + 1;
    const nextSeasonLabel = `${nextStartYear}-${String(nextStartYear + 1).slice(2)}`;
    const trainingLv = state.business?.trainingFacilityLevel ?? 2;
    const rolled = rolloverToNextSeason(
      state.teams,
      state.freeAgents,
      state.cba,
      nextStartYear,
      state.leagueSettings.capGrowthRatePct,
      {
        userTeamId: state.userTeamId,
        trainingFacilityLevel: trainingLv,
        playerStats: state.playerStats,
        preFaDecisions: state.preFaDecisions,
      }
    );
    const nextPreseasonReport = state.userTeamId
      ? buildPreseasonProgressionReport({
          season: nextSeasonLabel,
          userTeamId: state.userTeamId,
          changes: rolled.progressionChanges,
          retiredNames: rolled.retiredNames,
          trainingFacilityLevel: trainingLv,
        })
      : null;

    const existingHofIds = new Set(state.hallOfFame.map((h) => h.playerId));
    const hofRes = inductRetiredToHallOfFame(
      state.careerStats,
      rolled.retiredPlayers,
      state.season,
      existingHofIds
    );
    const nextHallOfFame = [...hofRes.newInductees, ...state.hallOfFame];

    const faInit = createInitialFreeAgencyState({
      teams: rolled.teams,
      freeAgents: rolled.freeAgents,
      userTeamId: state.userTeamId,
      offseasonYear: nextStartYear,
      cba: rolled.cba,
    });

    const extraInbox: InboxMessage[] = [...faInit.inboxMessages];
    if (hofRes.newInductees.length > 0) {
      extraInbox.unshift({
        id: `msg-hof-${nextStartYear}`,
        date: `${nextStartYear}-07-01`,
        category: 'media',
        senderName: '네이스미스 농구 명예의 전당',
        senderRole: 'Hall of Fame Committee',
        subject: `[명예의 전당 헌액] ${hofRes.newInductees.map((h) => h.name).join(', ')} 공식 입성!`,
        body:
          `은퇴를 선언한 레전드 선수들이 네이스미스 농구 명예의 전당(Hall of Fame)에 공식 헌액되었습니다.\n\n` +
          hofRes.newInductees
            .map((h) => `🏛️ ${h.name} (${h.primaryTeamId}) — ${h.summary} (HoF 지수 ${h.hofScore})`)
            .join('\n'),
        read: false,
        requiresAction: false,
        quickLinkTab: 'archive',
        quickLinkLabel: '명예의 전당 보기',
      });
    }

    const openLog: ActivityLog = {
      id: `log-fa-open-${Date.now()}`,
      date: `${nextStartYear}-07-01`,
      type: 'system',
      message: `🔥 ${nextStartYear} 7월 1일 NBA FA 시장(모라토리엄) 개막! (신규 만료 FA 합류 · 총 ${faInit.freeAgents.length}명 · 캡 +7%)`,
    };
    const cbaEventLogs: ActivityLog[] = (rolled.cbaEvents ?? []).map((msg, idx) => ({
      id: `log-cba-roll-${nextStartYear}-${idx}-${Date.now()}`,
      date: `${nextStartYear}-07-01`,
      type: 'system',
      message: msg,
    }));

    set({
      season: nextSeasonLabel,
      seasonStartYear: nextStartYear,
      currentDate: `${nextStartYear}-07-01`,
      gamePhase: '오프시즌 FA',
      cba: rolled.cba,
      teams: faInit.teams,
      freeAgents: faInit.freeAgents,
      freeAgency: faInit.freeAgency,
      offseason: state.offseason ? { ...state.offseason, stage: 'free_agency' } : null,
      careerStats: hofRes.careerStats,
      hallOfFame: nextHallOfFame,
      preseasonReport: nextPreseasonReport,
      preFaDecisions: {},
      inbox: [...extraInbox, ...state.inbox].slice(0, 80),
      logs: [openLog, ...cbaEventLogs, ...faInit.logs, ...state.logs].slice(0, 200),
      activeTab: 'fa',
      toast: {
        message: `${nextStartYear} 7월 1일 FA 시장 개막! 모라토리엄(7/1~7/5) 구두 합의 및 캡 홀드/RFA 관리를 시작하세요.`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  advanceFaDays: async (days) => {
    const state = get();
    if (!state.freeAgency) return;

    let teams = state.teams;
    let freeAgents = state.freeAgents;
    let faState = state.freeAgency;
    const allInbox: InboxMessage[] = [];
    const allLogs: ActivityLog[] = [];
    let lifted = false;
    let urgentRfaHit = false;

    const prevUserRfaIds = new Set(
      faState.offers
        .filter((o) => {
          const fa = freeAgents.find((f) => f.id === o.faId);
          return o.status === 'offer_sheet_rfa' && fa?.prevTeamId === state.userTeamId;
        })
        .map((o) => o.id)
    );

    for (let i = 0; i < days; i++) {
      if (faState.currentDate >= faState.closingDate) break;
      const step = advanceFreeAgencyDay({
        teams,
        freeAgents,
        freeAgency: faState,
        userTeamId: state.userTeamId,
        cba: state.cba,
      });
      teams = step.teams;
      freeAgents = step.freeAgents;
      faState = step.freeAgency;
      allInbox.unshift(...step.inboxMessages);
      allLogs.unshift(...step.logs);
      if (step.moratoriumJustLifted) lifted = true;

      // Pause immediately if a new rival Offer Sheet arrived on a user-owned RFA!
      const newUserRfa = faState.offers.find((o) => {
        if (o.status !== 'offer_sheet_rfa' || prevUserRfaIds.has(o.id)) return false;
        const fa = freeAgents.find((f) => f.id === o.faId);
        return fa?.prevTeamId === state.userTeamId;
      });
      if (newUserRfa) {
        urgentRfaHit = true;
        break;
      }
    }

    set({
      currentDate: faState.currentDate,
      teams,
      freeAgents,
      freeAgency: faState,
      inbox: [...allInbox, ...state.inbox].slice(0, 80),
      logs: [...allLogs, ...state.logs].slice(0, 200),
      toast: {
        message: urgentRfaHit
          ? `🚨 자팀 RFA에 타 구단 오퍼시트가 도착했습니다! 48시간 내에 매칭 여부를 결정하세요.`
          : lifted
            ? `🎉 7월 6일 모라토리엄 해제! 구두 합의 계약이 공식 발효되었습니다.`
            : faState.currentDate >= faState.closingDate
              ? `7월 30일 FA 시장이 마감되었습니다. 상단 버튼으로 새 시즌을 개막하세요!`
              : `FA 시장 ${faState.currentDate} 진행 완료`,
        tone: urgentRfaHit ? 'error' : lifted ? 'success' : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  advanceFaToMoratoriumLift: async () => {
    const state = get();
    if (!state.freeAgency || !state.freeAgency.isMoratorium) return;
    await get().advanceFaDays(6);
  },

  submitFaOffer: async (input) => {
    const state = get();
    if (!state.userTeamId) return false;
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    const fa = state.freeAgents.find((f) => f.id === input.faId);
    if (!userTeam || !fa) return false;

    const usage = state.freeAgency?.teamExceptions[userTeam.id] ?? createEmptyExceptionUsage();
    const valCheck = validateFaContractOffer({
      team: userTeam,
      fa,
      years: input.years,
      firstYearSalary: input.firstYearSalary,
      option: input.option,
      hasNtc: input.hasNtc,
      exceptionUsed: input.exceptionUsed,
      freeAgents: state.freeAgents,
      cba: state.cba,
      usage,
    });
    if (!valCheck.valid) {
      set({ toast: { message: valCheck.reasons[0] ?? 'CBA 규정 위반으로 제안할 수 없습니다.', tone: 'error' } });
      return false;
    }

    // Phase 30: 구단주 사치세 · 2nd Apron 예산 승인 게이트 (FA 계약)
    const faCapHit = input.exceptionUsed === 'two_way' ? 0 : input.firstYearSalary;
    const ownerGate = evaluateOwnerLuxuryTaxGate({
      team: userTeam,
      projectedPayroll: userTeam.payroll + faCapHit,
      context: 'fa',
      frontOffice: state.frontOffice,
      cba: state.cba,
      seasonStartYear: state.seasonStartYear,
      dealLabel: `${fa.name} FA 계약`,
    });
    if (!ownerGate.allowed) {
      set({
        toast: {
          message: `⛔ ${ownerGate.reason} (FA 빌더에서 [구단주 예산 승인 요청]을 먼저 완료하세요)`,
          tone: 'error',
        },
      });
      return false;
    }

    const sheet = {
      committedPayroll: userTeam.payroll,
      capHoldsTotal: 0,
      capChargeTotal: userTeam.payroll,
      capSpace: Math.max(0, state.cba.salaryCap - userTeam.payroll),
      roomUnderTax: Math.max(0, state.cba.luxuryTax - userTeam.payroll),
      roomUnderFirstApron: Math.max(0, state.cba.firstApron - userTeam.payroll),
      roomUnderSecondApron: Math.max(0, state.cba.secondApron - userTeam.payroll),
      apronStatus: 'over_cap' as const,
      stdCount: userTeam.players.filter((p) => !p.isTwoWay).length,
      twCount: userTeam.players.filter((p) => p.isTwoWay).length,
      nonTaxMleRemaining: Math.max(0, state.cba.nonTaxMle - usage.nonTaxMleUsed),
      taxMleRemaining: Math.max(0, state.cba.taxMle - usage.taxMleUsed),
      roomMleRemaining: Math.max(0, state.cba.roomMle - usage.roomMleUsed),
      baeAvailable: !usage.baeUsed,
      canUseNonTaxMle: true,
      canUseTaxMle: true,
      canUseRoomMle: true,
      canUseBae: true,
      canAcquireSnt: true,
    };
    const excCeil = getExceptionCeilingForFa(input.exceptionUsed, fa, sheet, state.cba);
    const raisePct = excCeil.raisePct;
    const totalValue = computeContractTotalValue(input.firstYearSalary, input.years, raisePct);

    const interest = evaluateFaOfferInterest({
      fa,
      team: userTeam,
      years: input.years,
      firstYearSalary: input.firstYearSalary,
      annualRaisePct: raisePct,
      option: input.option,
      hasNtc: input.hasNtc,
      competingOffers: state.freeAgency?.offers ?? [],
      cba: state.cba,
      facilityAppealBonus: computeFacilityBonuses(state.business).faAppealBonus,
    });

    const offerObj: FaContractOffer = {
      id: `offer-usr-${fa.id}-${Date.now()}`,
      faId: fa.id,
      teamId: userTeam.id,
      teamAbbr: userTeam.abbr,
      years: input.years,
      firstYearSalary: input.firstYearSalary,
      annualRaisePct: raisePct,
      totalValue,
      option: input.option,
      hasNtc: input.hasNtc,
      exceptionUsed: input.exceptionUsed,
      submittedDate: state.freeAgency?.currentDate ?? state.currentDate,
      status: 'pending',
      interestScore: interest.interestScore,
      rolePromise: input.rolePromise ?? state.faNegotiations[fa.id]?.agreedOffer?.rolePromise,
    };

    const agreedSession = Boolean(input.agreedFromDialogue) || state.faNegotiations[fa.id]?.status === 'agreed';

    // Regular Season (non-July FA) immediate signing when player accepts or multi-round negotiation agreed
    if (!state.freeAgency) {
      if (interest.verdict !== 'accept_ready' && !agreedSession && input.exceptionUsed !== 'two_way') {
        set({ toast: { message: interest.agentComment, tone: 'error' } });
        return false;
      }
      const tempFaState: FreeAgencyState = {
        offseasonYear: state.seasonStartYear,
        currentDate: state.currentDate,
        moratoriumEndDate: state.currentDate,
        closingDate: state.currentDate,
        isMoratorium: false,
        offers: [],
        teamExceptions: { [userTeam.id]: usage },
        completedSignings: [],
      };
      const fin = finalizeFaSigningOnState({
        teams: state.teams,
        freeAgents: state.freeAgents,
        freeAgency: tempFaState,
        offer: { ...offerObj, status: 'signed' },
        cba: state.cba,
        date: state.currentDate,
      });
      const log: ActivityLog = {
        id: `log-fa-${Date.now()}`,
        date: state.currentDate,
        type: 'signing',
        message: `[FA 영입] ${userTeam.abbr} — ${fa.name} (${input.years}년 ${formatMillions(totalValue)}, ${getExceptionLabel(input.exceptionUsed)})`,
      };
      set({
        teams: fin.teams,
        freeAgents: fin.freeAgents,
        logs: [log, ...state.logs].slice(0, 200),
        toast: { message: `${fa.name} 영입 완료! (${input.years}년 ${formatMillions(totalValue)})`, tone: 'success' },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return true;
    }

    // July Offseason Free Agency
    const nextFaState = structuredClone(state.freeAgency);
    // Replace any previous pending offer by user for same FA
    nextFaState.offers = nextFaState.offers.filter(
      (o) => !(o.faId === fa.id && o.teamId === userTeam.id && o.status === 'pending')
    );

    if (interest.verdict !== 'accept_ready' && !agreedSession) {
      nextFaState.offers.push(offerObj);
      set({
        freeAgency: nextFaState,
        toast: { message: interest.agentComment, tone: 'info' },
      });
      return false;
    }

    // Player accepted! Check opposing RFA vs Moratorium vs Immediate Official Signing
    const isOpposingRfa = Boolean(fa.isRfa && fa.prevTeamId && fa.prevTeamId !== userTeam.id && !fa.renounced);

    if (isOpposingRfa) {
      const deadline = nextFaState.isMoratorium
        ? addDaysIso(nextFaState.moratoriumEndDate, 2)
        : addDaysIso(nextFaState.currentDate, 2);
      nextFaState.offers = nextFaState.offers.filter((o) => o.faId !== fa.id);
      nextFaState.offers.push({
        ...offerObj,
        status: 'offer_sheet_rfa',
        rfaMatchDeadline: deadline,
      });
      const log: ActivityLog = {
        id: `log-os-${Date.now()}`,
        date: nextFaState.currentDate,
        type: 'system',
        message: `[RFA 오퍼시트 서명] ${fa.name} → ${userTeam.abbr} (${input.years}년 ${formatMillions(totalValue)}) · ${fa.prevTeamId} 48시간 매칭 마감 ${deadline}`,
      };
      set({
        freeAgency: nextFaState,
        logs: [log, ...state.logs].slice(0, 200),
        toast: {
          message: `📝 ${fa.name} RFA 오퍼시트 서명 완료! ${fa.prevTeamId} 구단의 48시간 매칭 마감(${deadline})을 기다립니다.`,
          tone: 'success',
        },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return true;
    }

    if (nextFaState.isMoratorium) {
      nextFaState.offers = nextFaState.offers.filter((o) => o.faId !== fa.id);
      nextFaState.offers.push({ ...offerObj, status: 'verbal_agreed' });
      const log: ActivityLog = {
        id: `log-va-${Date.now()}`,
        date: nextFaState.currentDate,
        type: 'signing',
        message: `[모라토리엄 구두 합의] ${userTeam.abbr} — ${fa.name} (${input.years}년 ${formatMillions(totalValue)}, 7월 6일 공식 발효)`,
      };
      set({
        freeAgency: nextFaState,
        logs: [log, ...state.logs].slice(0, 200),
        toast: {
          message: `🤝 ${fa.name} 구두 합의 완료! (${input.years}년 ${formatMillions(totalValue)}) · 7월 6일 모라토리엄 해제 시 공식 발효됩니다.`,
          tone: 'success',
        },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return true;
    }

    // Post-Moratorium UFA or Own RFA -> Official Signing immediately!
    const fin = finalizeFaSigningOnState({
      teams: state.teams,
      freeAgents: state.freeAgents,
      freeAgency: nextFaState,
      offer: { ...offerObj, status: 'signed' },
      cba: state.cba,
      date: nextFaState.currentDate,
    });
    const log: ActivityLog = {
      id: `log-sign-${Date.now()}`,
      date: nextFaState.currentDate,
      type: 'signing',
      message: `[FA 공식 계약] ${userTeam.abbr} — ${fa.name} (${input.years}년 ${formatMillions(totalValue)}, ${getExceptionLabel(input.exceptionUsed)})`,
    };
    const hcNote = valCheck.triggersHardCap
      ? ` (⚠️ ${valCheck.triggersHardCap === '1st' ? '1st' : '2nd'} Apron 하드캡 발동)`
      : '';
    set({
      teams: fin.teams,
      freeAgents: fin.freeAgents,
      freeAgency: fin.freeAgency,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `✅ ${fa.name} 공식 계약 완료! (${input.years}년 ${formatMillions(totalValue)})${hcNote}`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  requestOwnerBudgetException: async (projectedPayroll, context, dealLabel, options) => {
    const state = get();
    if (!state.userTeamId) return false;
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return false;

    const baseFo =
      state.frontOffice ??
      createInitialFrontOfficeState(userTeam, state.teams, state.cba, state.currentDate);
    const res = requestOwnerBudgetApproval({
      team: userTeam,
      projectedPayroll,
      context,
      frontOffice: baseFo,
      cba: state.cba,
      seasonStartYear: state.seasonStartYear,
      currentDate: state.freeAgency?.currentDate ?? state.currentDate,
      dealLabel,
      roll: options?.agreedFromDialogue ? 0 : undefined,
    });

    set({
      frontOffice: res.frontOffice,
      logs: [res.log, ...state.logs].slice(0, 200),
      inbox: [res.inboxMessage, ...state.inbox].slice(0, 80),
      toast: {
        message: res.message,
        tone: res.approved ? 'success' : 'error',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return res.approved;
  },

  negotiateFaRound: async (faId, offer) => {
    const state = get();
    if (!state.userTeamId) return null;
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    const fa = state.freeAgents.find((f) => f.id === faId);
    if (!userTeam || !fa) return null;

    const activeDate = state.freeAgency?.currentDate ?? state.currentDate;
    const prevSession = state.faNegotiations[faId] ?? null;
    if (
      prevSession?.status === 'walked_away' &&
      prevSession.cooldownUntilDate &&
      activeDate < prevSession.cooldownUntilDate
    ) {
      set({
        toast: {
          message: `⛔ ${fa.name} 에이전트가 협상 철수 상태입니다 (${prevSession.cooldownUntilDate}까지 쿨다운).`,
          tone: 'error',
        },
      });
      return prevSession;
    }

    const usage = state.freeAgency?.teamExceptions[userTeam.id] ?? createEmptyExceptionUsage();
    const valCheck = validateFaContractOffer({
      team: userTeam,
      fa,
      years: offer.years,
      firstYearSalary: offer.firstYearSalary,
      option: offer.option,
      hasNtc: offer.hasNtc,
      exceptionUsed: offer.exceptionUsed,
      freeAgents: state.freeAgents,
      cba: state.cba,
      usage,
    });
    if (!valCheck.valid) {
      set({
        toast: {
          message: valCheck.reasons[0] ?? 'CBA 규정 위반으로 협상안을 제시할 수 없습니다.',
          tone: 'error',
        },
      });
      return prevSession;
    }

    const raisePct =
      offer.exceptionUsed === 'full_bird' || offer.exceptionUsed === 'early_bird'
        ? 0.08
        : offer.exceptionUsed === 'two_way'
          ? 0
          : 0.05;

    const res = advanceFaNegotiationRound({
      session: prevSession?.status === 'walked_away' ? null : prevSession,
      fa,
      team: userTeam,
      offer,
      annualRaisePct: raisePct,
      competingOffers: state.freeAgency?.offers ?? [],
      cba: state.cba,
      currentDate: activeDate,
      facilityAppealBonus: computeFacilityBonuses(state.business).faAppealBonus,
    });

    const nextNegotiations = {
      ...state.faNegotiations,
      [faId]: res.session,
    };

    set({
      faNegotiations: nextNegotiations,
      toast: {
        message:
          res.turn.status === 'accepted'
            ? `🤝 ${fa.name} 다중 라운드 협상 최종 합의! 이제 [공식 계약서 서명]을 눌러 영입을 완료하세요.`
            : res.turn.status === 'walked_away'
              ? `⛔ ${fa.name} 협상 결렬 (인내심 소진 · ${res.session.cooldownUntilDate}까지 쿨다운)`
              : `💬 ${fa.name} 에이전트 역제안 도착 (${res.session.round}/${res.session.maxRounds}R · 인내심 ${res.session.patience}%)`,
        tone:
          res.turn.status === 'accepted'
            ? 'success'
            : res.turn.status === 'walked_away'
              ? 'error'
              : 'info',
      },
    });
    return res.session;
  },

  resetFaNegotiation: (faId) => {
    const state = get();
    const next = { ...state.faNegotiations };
    delete next[faId];
    set({ faNegotiations: next });
  },

  submitSignAndTrade: async (proposal, options) => {
    const state = get();
    if (!state.freeAgency || !state.userTeamId) return false;

    const val = validateSignAndTrade({
      teams: state.teams,
      freeAgents: state.freeAgents,
      freeAgency: state.freeAgency,
      proposal,
      cba: state.cba,
      seasonStartYear: state.seasonStartYear,
    });
    if (!val.valid) {
      set({ toast: { message: val.reasons[0] ?? '사인앤트레이드 CBA 규정 위반입니다.', tone: 'error' } });
      return false;
    }

    // Phase 30: 구단주 사치세 · 2nd Apron 예산 승인 게이트 (사인앤트레이드)
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (userTeam) {
      const sentOutSal = proposal.sendPlayerIds.reduce((s, pid) => {
        const pl = userTeam.players.find((p) => p.id === pid);
        return s + (pl && !pl.isTwoWay ? pl.salary : 0);
      }, 0);
      const projectedPayroll = userTeam.payroll - sentOutSal + proposal.firstYearSalary;
      const gate = evaluateOwnerLuxuryTaxGate({
        team: userTeam,
        projectedPayroll,
        context: 'snt',
        frontOffice: state.frontOffice,
        cba: state.cba,
        seasonStartYear: state.seasonStartYear,
        dealLabel: '사인앤트레이드',
      });
      if (!gate.allowed) {
        set({
          toast: {
            message: `⛔ ${gate.reason} (FA 빌더에서 [구단주 예산 승인 요청]을 먼저 완료하세요)`,
            tone: 'error',
          },
        });
        return false;
      }
    }

    if (!options?.agreedFromDialogue) {
      const ai = evaluateSignAndTradeAI({
        teams: state.teams,
        freeAgents: state.freeAgents,
        freeAgency: state.freeAgency,
        proposal,
        cba: state.cba,
        seasonStartYear: state.seasonStartYear,
      });
      if (!ai.playerAccepted) {
        set({ toast: { message: ai.playerComment, tone: 'error' } });
        return false;
      }
      if (!ai.originAccepted) {
        set({ toast: { message: ai.originComment, tone: 'error' } });
        return false;
      }
    }

    const applied = applySignAndTrade({
      teams: state.teams,
      freeAgents: state.freeAgents,
      freeAgency: state.freeAgency,
      proposal,
      cba: state.cba,
      season: state.season,
    });

    const movedIds = new Set(proposal.sendPlayerIds);
    const log: ActivityLog = {
      id: `log-snt-${Date.now()}`,
      date: state.freeAgency.currentDate,
      type: 'trade',
      message: applied.record.headline,
    };

    set({
      teams: applied.teams,
      freeAgents: applied.freeAgents,
      freeAgency: applied.freeAgency,
      leagueTrades: [applied.record, ...state.leagueTrades].slice(0, 120),
      userTradeBlockIds: state.userTradeBlockIds.filter((id) => !movedIds.has(id)),
      inbox: [applied.inboxMessage, ...state.inbox].slice(0, 80),
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `🔥 사인앤트레이드 성사! ${applied.signing.faName} 합류 (1st Apron 하드캡 자동 발동)`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  renounceCapHold: async (faId) => {
    const state = get();
    if (!state.userTeamId) return;
    const target = state.freeAgents.find((f) => f.id === faId && f.prevTeamId === state.userTeamId);
    if (!target || target.renounced) return;
    const freed = target.capHold ?? 0;
    const nextFAs = renouncePlayerBirdRights(state.freeAgents, state.userTeamId, faId);
    const log: ActivityLog = {
      id: `log-renounce-${Date.now()}`,
      date: state.freeAgency?.currentDate ?? state.currentDate,
      type: 'system',
      message: `[버드권 포기] ${target.name} 캡 홀드(${formatMillions(freed)}) 해제 → 샐러리캡 공간 확보`,
    };
    set({
      freeAgents: nextFAs,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `${target.name} 버드권을 포기했습니다. 캡 홀드 ${formatMillions(freed)}이 즉시 해제되었습니다!`,
        tone: 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  toggleOwnRfaQo: async (faId) => {
    const state = get();
    if (!state.userTeamId) return;
    const target = state.freeAgents.find((f) => f.id === faId && f.prevTeamId === state.userTeamId);
    if (!target) return;
    const nextFAs = toggleRfaQualifyingOffer(state.freeAgents, state.userTeamId, faId);
    const updated = nextFAs.find((f) => f.id === faId);
    set({
      freeAgents: nextFAs,
      toast: {
        message: updated?.qoExtended
          ? `${target.name}에게 퀄리파잉 오퍼(QO)를 부여해 RFA 48시간 매칭 권한을 확보했습니다.`
          : `${target.name}의 퀄리파잉 오퍼를 철회했습니다. (완전 자유계약 UFA 전환)`,
        tone: 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  decideRfaMatch: async (offerId, match) => {
    const state = get();
    if (!state.freeAgency || !state.userTeamId) return;
    const offer = state.freeAgency.offers.find((o) => o.id === offerId && o.status === 'offer_sheet_rfa');
    if (!offer) return;
    const fa = state.freeAgents.find((f) => f.id === offer.faId);
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!fa || !userTeam || fa.prevTeamId !== userTeam.id) return;

    if (match) {
      if (userTeam.hardCap === '1st' && userTeam.payroll + offer.firstYearSalary > state.cba.firstApron) {
        set({ toast: { message: '1st Apron 하드캡 초과로 오퍼시트를 매칭할 수 없습니다.', tone: 'error' } });
        return;
      }
      if (userTeam.hardCap === '2nd' && userTeam.payroll + offer.firstYearSalary > state.cba.secondApron) {
        set({ toast: { message: '2nd Apron 하드캡 초과로 오퍼시트를 매칭할 수 없습니다.', tone: 'error' } });
        return;
      }
    }

    const finalOffer: FaContractOffer = match
      ? {
          ...offer,
          teamId: userTeam.id,
          teamAbbr: userTeam.abbr,
          exceptionUsed: 'full_bird',
          status: 'matched',
        }
      : { ...offer, status: 'signed' };

    const fin = finalizeFaSigningOnState({
      teams: state.teams,
      freeAgents: state.freeAgents,
      freeAgency: state.freeAgency,
      offer: finalOffer,
      cba: state.cba,
      date: state.freeAgency.currentDate,
      wasRfaMatch: match,
    });

    const log: ActivityLog = {
      id: `log-rfa-dec-${Date.now()}`,
      date: state.freeAgency.currentDate,
      type: 'signing',
      message: match
        ? `[RFA 오퍼시트 매칭!] ${userTeam.abbr}, ${fa.name} (${offer.years}년 ${formatMillions(offer.totalValue)}) 매칭 잔류 확정`
        : `[RFA 매칭 포기] ${fa.name}, ${offer.teamAbbr} (${offer.years}년 ${formatMillions(offer.totalValue)}) 이적`,
    };

    set({
      teams: fin.teams,
      freeAgents: fin.freeAgents,
      freeAgency: fin.freeAgency,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: match
          ? `✅ ${fa.name} 오퍼시트를 공식 매칭해 팀에 잔류시켰습니다!`
          : `${fa.name} 매칭을 포기했습니다. (${offer.teamAbbr} 이적)`,
        tone: match ? 'success' : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  finishFreeAgencyAndStartSeason: async () => {
    const state = get();
    let teams = state.teams;
    let freeAgents = state.freeAgents;
    let faState = state.freeAgency;

    // Auto-settle any remaining verbal agreements or open RFA offer sheets
    if (faState) {
      const pendingSettles = faState.offers.filter(
        (o) => o.status === 'verbal_agreed' || o.status === 'offer_sheet_rfa'
      );
      for (const off of pendingSettles) {
        if (!freeAgents.some((f) => f.id === off.faId)) continue;
        const fin = finalizeFaSigningOnState({
          teams,
          freeAgents,
          freeAgency: faState,
          offer: off,
          cba: state.cba,
          date: faState.currentDate,
        });
        teams = fin.teams;
        freeAgents = fin.freeAgents;
        faState = fin.freeAgency;
      }
    }

    const filled = fillUnderstaffedAiRosters(
      teams,
      freeAgents,
      state.cba,
      state.userTeamId,
      state.seasonStartYear
    );
    const nextStartYear = state.seasonStartYear;
    const nextSeasonLabel = `${nextStartYear}-${String(nextStartYear + 1).slice(2)}`;

    const schedBundle = generateSeasonScheduleBundle(filled.teams, nextStartYear * 100 + 7, nextStartYear);
    const nextCup = createInitialNbaCupState(nextSeasonLabel, schedBundle.cupGroups, nextStartYear);
    const nextDraftClass = generateFutureDraftClass(nextStartYear + 1);
    const startDate = `${nextStartYear}-10-01`;
    const nextUserTeam = filled.teams.find((t) => t.id === state.userTeamId);
    const newSeasonInbox = nextUserTeam
      ? createInitialOnboardingInbox(nextUserTeam, state.cba, startDate, nextSeasonLabel)
      : [];

    const log: ActivityLog = {
      id: `log-camp-${Date.now()}`,
      date: startDate,
      type: 'system',
      message: `🎉 ${nextSeasonLabel} 트레이닝 캠프 개막! (7월 FA 총 ${faState?.completedSignings.length ?? 0}건 계약 완료)`,
    };

    const nextFrontOfficeCamp = nextUserTeam
      ? createInitialFrontOfficeState(nextUserTeam, filled.teams, state.cba, startDate, state.frontOffice)
      : state.frontOffice;
    const campTeams = filled.teams.map((t) => ensureTeamLockerProfile(t));
    const campUserTeam = campTeams.find((t) => t.id === state.userTeamId);
    const nextLockerRoomCamp = campUserTeam
      ? createInitialLockerRoomState(campUserTeam, nextSeasonLabel, startDate, state.lockerRoom)
      : state.lockerRoom;
    const nextDevelopmentCamp = campUserTeam
      ? createInitialDevelopmentState(campUserTeam, campTeams, schedBundle.schedule, startDate, state.development)
      : state.development;
    const nextDeadlineCamp = createInitialDeadlineMarketState(
      campTeams,
      state.userTeamId,
      nextSeasonLabel,
      startDate,
      nextStartYear
    );

    set({
      season: nextSeasonLabel,
      seasonStartYear: nextStartYear,
      currentDate: startDate,
      gamePhase: '트레이닝 캠프',
      teams: campTeams,
      freeAgents: filled.freeAgents,
      schedule: schedBundle.schedule,
      nbaCup: nextCup,
      allStar: null,
      showcaseResults: {},
      recentResults: [],
      playerStats: {},
      playoffs: null,
      offseason: null,
      freeAgency: null,
      upcomingDraftClass: nextDraftClass,
      activeEvent: null,
      userTradeBlockIds: [],
      counterOfferDraft: null,
      scouting: createInitialScoutingState(nextDraftClass, nextStartYear + 1),
      currentAwards: null,
      frontOffice: nextFrontOfficeCamp,
      lockerRoom: nextLockerRoomCamp,
      development: nextDevelopmentCamp,
      deadlineMarket: nextDeadlineCamp,
      deadlineCountdown: null,
      tradeInitialSubTab: null,
      boardOfGovernors: createInitialBogState({
        teams: campTeams,
        userTeamId: state.userTeamId,
        season: nextSeasonLabel,
        seasonStartYear: nextStartYear,
        cba: state.cba,
        prev: state.boardOfGovernors,
      }),
      inbox: [...newSeasonInbox, ...state.inbox].slice(0, 80),
      selectedMessageId: newSeasonInbox[0]?.id ?? null,
      prepReviewed: false,
      activeTab: 'home',
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `${nextSeasonLabel} 트레이닝 캠프가 시작되었습니다!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  startNextSeason: async () => {
    const state = get();
    if (state.freeAgency) {
      await get().finishFreeAgencyAndStartSeason();
      return;
    }
    const nextStartYear = state.seasonStartYear + 1;
    const nextSeasonLabel = `${nextStartYear}-${String(nextStartYear + 1).slice(2)}`;
    const trainingLv = state.business?.trainingFacilityLevel ?? 2;
    const rolled = rolloverToNextSeason(
      state.teams,
      state.freeAgents,
      state.cba,
      nextStartYear,
      state.leagueSettings.capGrowthRatePct,
      {
        userTeamId: state.userTeamId,
        trainingFacilityLevel: trainingLv,
        playerStats: state.playerStats,
        preFaDecisions: state.preFaDecisions,
      }
    );
    const nextPreseasonReport = state.userTeamId
      ? buildPreseasonProgressionReport({
          season: nextSeasonLabel,
          userTeamId: state.userTeamId,
          changes: rolled.progressionChanges,
          retiredNames: rolled.retiredNames,
          trainingFacilityLevel: trainingLv,
        })
      : null;
    const filled = fillUnderstaffedAiRosters(rolled.teams, rolled.freeAgents, rolled.cba, state.userTeamId, nextStartYear);

    const existingHofIds = new Set(state.hallOfFame.map((h) => h.playerId));
    const hofRes = inductRetiredToHallOfFame(
      state.careerStats,
      rolled.retiredPlayers,
      state.season,
      existingHofIds
    );
    const nextHallOfFame = [...hofRes.newInductees, ...state.hallOfFame];

    const schedBundle = generateSeasonScheduleBundle(filled.teams, nextStartYear * 100 + 7, nextStartYear);
    const nextCup = createInitialNbaCupState(nextSeasonLabel, schedBundle.cupGroups, nextStartYear);
    const nextDraftClass = generateFutureDraftClass(nextStartYear + 1);
    const startDate = `${nextStartYear}-10-01`;
    const nextUserTeam = filled.teams.find((t) => t.id === state.userTeamId);
    const newSeasonInbox = nextUserTeam
      ? createInitialOnboardingInbox(nextUserTeam, rolled.cba, startDate, nextSeasonLabel)
      : [];

    if (hofRes.newInductees.length > 0) {
      newSeasonInbox.unshift({
        id: `msg-hof-${nextStartYear}`,
        date: startDate,
        category: 'media',
        senderName: '네이스미스 농구 명예의 전당',
        senderRole: 'Hall of Fame Committee',
        subject: `[명예의 전당 헌액] ${hofRes.newInductees.map((h) => h.name).join(', ')} 공식 입성!`,
        body:
          `은퇴를 선언한 레전드 선수들이 네이스미스 농구 명예의 전당(Hall of Fame)에 공식 헌액되었습니다.\n\n` +
          hofRes.newInductees
            .map((h) => `🏛️ ${h.name} (${h.primaryTeamId}) — ${h.summary} (HoF 지수 ${h.hofScore})`)
            .join('\n') +
          `\n\n[어워드 & 명예의 전당] 탭에서 역대 헌액자 명단을 확인하세요.`,
        read: false,
        requiresAction: false,
        quickLinkTab: 'archive',
        quickLinkLabel: '명예의 전당 보기',
      });
    }

    const cbaEventLogs: ActivityLog[] = (rolled.cbaEvents ?? []).map((msg, idx) => ({
      id: `log-cba-roll-skip-${nextStartYear}-${idx}-${Date.now()}`,
      date: startDate,
      type: 'system',
      message: msg,
    }));

    const log: ActivityLog = {
      id: `log-newseason-${Date.now()}`,
      date: startDate,
      type: 'system',
      message: `🎉 ${nextSeasonLabel} 시즌 개막! (샐러리캡 +${state.leagueSettings.capGrowthRatePct}% 상승, 은퇴 ${rolled.retiredNames.length}명${hofRes.newInductees.length > 0 ? ` · 명예의 전당 헌액 ${hofRes.newInductees.length}명` : ''})`,
    };

    const nextFrontOfficeNew = nextUserTeam
      ? createInitialFrontOfficeState(nextUserTeam, filled.teams, rolled.cba, startDate, state.frontOffice)
      : state.frontOffice;
    const rolloverTeams = filled.teams.map((t) => ensureTeamLockerProfile(t));
    const rolloverUserTeam = rolloverTeams.find((t) => t.id === state.userTeamId);
    const nextLockerRoomNew = rolloverUserTeam
      ? createInitialLockerRoomState(rolloverUserTeam, nextSeasonLabel, startDate, state.lockerRoom)
      : state.lockerRoom;
    const nextDevelopmentNew = rolloverUserTeam
      ? createInitialDevelopmentState(rolloverUserTeam, rolloverTeams, schedBundle.schedule, startDate, state.development)
      : state.development;
    const nextDeadlineNew = createInitialDeadlineMarketState(
      rolloverTeams,
      state.userTeamId,
      nextSeasonLabel,
      startDate,
      nextStartYear
    );

    set({
      season: nextSeasonLabel,
      seasonStartYear: nextStartYear,
      currentDate: startDate,
      gamePhase: '트레이닝 캠프',
      cba: rolled.cba,
      teams: rolloverTeams,
      freeAgents: filled.freeAgents,
      schedule: schedBundle.schedule,
      nbaCup: nextCup,
      allStar: null,
      showcaseResults: {},
      recentResults: [],
      playerStats: {},
      playoffs: null,
      offseason: null,
      freeAgency: null,
      upcomingDraftClass: nextDraftClass,
      activeEvent: null,
      userTradeBlockIds: [],
      counterOfferDraft: null,
      scouting: createInitialScoutingState(nextDraftClass, nextStartYear + 1),
      currentAwards: null,
      careerStats: hofRes.careerStats,
      hallOfFame: nextHallOfFame,
      frontOffice: nextFrontOfficeNew,
      lockerRoom: nextLockerRoomNew,
      development: nextDevelopmentNew,
      deadlineMarket: nextDeadlineNew,
      deadlineCountdown: null,
      tradeInitialSubTab: null,
      boardOfGovernors: createInitialBogState({
        teams: rolloverTeams,
        userTeamId: state.userTeamId,
        season: nextSeasonLabel,
        seasonStartYear: nextStartYear,
        cba: rolled.cba,
        prev: state.boardOfGovernors,
      }),
      preseasonReport: nextPreseasonReport,
      preFaDecisions: {},
      inbox: [...newSeasonInbox, ...state.inbox].slice(0, 80),
      selectedMessageId: newSeasonInbox[0]?.id ?? null,
      prepReviewed: false,
      activeTab: 'home',
      logs: [log, ...cbaEventLogs, ...state.logs].slice(0, 200),
      toast: { message: `${nextSeasonLabel} 프리시즌이 시작되었습니다!`, tone: 'success' },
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
      const teams = snap.state.teams.map((t) => ({
        ...t,
        wins: t.wins ?? 0,
        losses: t.losses ?? 0,
        homeWins: t.homeWins ?? 0,
        homeLosses: t.homeLosses ?? 0,
        awayWins: t.awayWins ?? 0,
        awayLosses: t.awayLosses ?? 0,
        pointsFor: t.pointsFor ?? 0,
        pointsAgainst: t.pointsAgainst ?? 0,
        streak: t.streak ?? 0,
        last10: t.last10 ?? [],
      }));
      const yr = Number(snap.state.season.slice(0, 4)) || 2026;
      const userTeam = teams.find((t) => t.id === snap.state.userTeamId);
      const restoredInbox =
        snap.state.inbox && snap.state.inbox.length > 0
          ? snap.state.inbox
          : userTeam
            ? createInitialOnboardingInbox(userTeam, get().cba, snap.state.currentDate, snap.state.season)
            : [];

      const restoredSchedule = snap.state.schedule?.length
        ? snap.state.schedule
        : generateSeasonSchedule(teams, yr * 100 + 7, yr);
      const restoredCup =
        snap.state.nbaCup ?? reconstructNbaCupFromSchedule(snap.state.season, teams, restoredSchedule, yr);
      const restoredLeagueRecords = migrateLeagueRecordsSeededJerseys(
        snap.state.leagueRecords ?? createInitialLeagueRecordsState()
      );
      const staffTeams = ensureLeagueJerseyNumbers(
        teams.map((t) => ensureTeamLockerProfile(ensureTeamStaff(t))),
        restoredLeagueRecords
      );
      const restoredUserTeam = staffTeams.find((t) => t.id === snap.state.userTeamId);
      const restoredFrontOffice =
        snap.state.frontOffice ??
        (restoredUserTeam
          ? createInitialFrontOfficeState(restoredUserTeam, staffTeams, get().cba, snap.state.currentDate)
          : null);
      const restoredLockerRoom =
        snap.state.lockerRoom ??
        (restoredUserTeam
          ? createInitialLockerRoomState(restoredUserTeam, snap.state.season, snap.state.currentDate)
          : null);
      const restoredDevelopment =
        snap.state.development ??
        (restoredUserTeam
          ? createInitialDevelopmentState(restoredUserTeam, staffTeams, restoredSchedule, snap.state.currentDate)
          : null);
      const restoredDeadlineMarket =
        snap.state.deadlineMarket ??
        createInitialDeadlineMarketState(
          staffTeams,
          snap.state.userTeamId,
          snap.state.season,
          snap.state.currentDate,
          yr
        );

      set({
        season: snap.state.season,
        seasonStartYear: yr,
        currentDate: snap.state.currentDate,
        gamePhase: snap.state.gamePhase,
        userTeamId: snap.state.userTeamId,
        teams: staffTeams,
        freeAgents: snap.state.freeAgents,
        logs: snap.state.logs,
        schedule: restoredSchedule,
        nbaCup: restoredCup,
        allStar: snap.state.allStar ?? null,
        showcaseResults: snap.state.showcaseResults ?? {},
        recentResults: snap.state.recentResults ?? [],
        playerStats: snap.state.playerStats ?? {},
        playoffs: snap.state.playoffs ?? null,
        offseason: snap.state.offseason
          ? {
              ...snap.state.offseason,
              pickSlots:
                snap.state.offseason.pickSlots ??
                snap.state.offseason.draftOrder.map((tid, idx) => ({
                  pickNumber: idx + 1,
                  round: idx < 30 ? (1 as const) : (2 as const),
                  originalTeamId: tid,
                  ownerTeamId: tid,
                })),
              activeTradeOffers: snap.state.offseason.activeTradeOffers ?? [],
              udfaSignedIds: snap.state.offseason.udfaSignedIds ?? [],
              draftTradesCount: snap.state.offseason.draftTradesCount ?? 0,
              draftNightTrades: snap.state.offseason.draftNightTrades ?? [],
            }
          : null,
        freeAgency: snap.state.freeAgency ?? null,
        activeEvent: null,
        inbox: restoredInbox,
        selectedMessageId: restoredInbox[0]?.id ?? null,
        prepReviewed: snap.state.prepReviewed ?? false,
        leagueTrades: snap.state.leagueTrades ?? [],
        userTradeBlockIds: snap.state.userTradeBlockIds ?? [],
        counterOfferDraft: null,
        scouting:
          snap.state.scouting ?? createInitialScoutingState(get().upcomingDraftClass, yr + 1),
        currentAwards: snap.state.currentAwards ?? null,
        seasonHistory: snap.state.seasonHistory ?? [],
        careerStats: snap.state.careerStats ?? {},
        hallOfFame: snap.state.hallOfFame ?? [],
        frontOffice: restoredFrontOffice,
        lockerRoom: restoredLockerRoom,
        development: restoredDevelopment,
        deadlineMarket: restoredDeadlineMarket,
        deadlineCountdown: snap.state.deadlineCountdown ?? null,
        tradeInitialSubTab: null,
        rumorBackchannel:
          snap.state.rumorBackchannel ??
          createInitialRumorBackchannelState({
            teams: staffTeams,
            userTeamId: snap.state.userTeamId,
            currentDate: snap.state.currentDate,
            agentNetwork: snap.state.agentNetwork,
          }),
        trainingCampLab:
          snap.state.trainingCampLab ??
          (restoredUserTeam
            ? createInitialTrainingCampLabState(restoredUserTeam, snap.state.currentDate)
            : null),
        boardOfGovernors:
          snap.state.boardOfGovernors ??
          createInitialBogState({
            teams: staffTeams,
            userTeamId: snap.state.userTeamId,
            season: snap.state.season,
            seasonStartYear: yr,
            cba: get().cba,
          }),
        leagueSettings: normalizeLeagueSettings(snap.state.leagueSettings),
        business:
          snap.state.business ??
          (restoredUserTeam ? createInitialBusinessState(restoredUserTeam) : null),
        gmCareer: snap.state.gmCareer ?? createInitialGmCareerState(),
        preseasonReport: snap.state.preseasonReport ?? null,
        leagueRecords: restoredLeagueRecords,
        newsFeed:
          snap.state.newsFeed ??
          createInitialNewsFeed(staffTeams, snap.state.userTeamId, snap.state.season, snap.state.currentDate),
        preFaDecisions: snap.state.preFaDecisions ?? {},
        activeDialogue: null,
        dialogueBusy: false,
        dialogueCooldowns: snap.state.dialogueCooldowns ?? {},
        dialogueTranscripts: snap.state.dialogueTranscripts ?? [],
        agentNetwork: ensureAgentNetworkState(
          snap.state.agentNetwork,
          snap.state.userTeamId,
          snap.state.currentDate
        ),
        pendingPlannerTrade: null,
        financeInitialSubTab: null,
        savedCapPlanScenarios: snap.state.savedCapPlanScenarios ?? [],
        activeTab: 'home',
        selectedPlayerId: null,
        profilePlayerId: null,
        activeBoxScore: null,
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

  exportSlotJson: async (slotId) => {
    try {
      const snap = await loadSnapshot(slotId);
      if (!snap) return null;
      return JSON.stringify(snap, null, 2);
    } catch {
      return null;
    }
  },

  importSaveJson: async (jsonText, slotId, loadImmediately = false) => {
    const check = validateSaveSnapshotJson(jsonText);
    if (!check.valid || !check.snapshot) {
      set({ toast: { message: check.error ?? '유효하지 않은 세이브 JSON 파일입니다.', tone: 'error' } });
      return false;
    }
    try {
      const targetSlot = Math.max(1, Math.min(5, slotId));
      check.snapshot.meta.slotId = targetSlot;
      await saveSnapshot(check.snapshot);
      const metas = await listSaveMetas();
      set({
        saveMetas: metas,
        toast: {
          message: `백업 파일(${check.summary?.userTeamName ?? '세이브'})을 슬롯 ${targetSlot}에 복원했습니다.`,
          tone: 'success',
        },
      });
      if (loadImmediately) {
        await get().loadFromSlot(targetSlot);
      }
      return true;
    } catch {
      set({ toast: { message: '세이브 복원 중 오류가 발생했습니다.', tone: 'error' } });
      return false;
    }
  },

  updateLeagueSettings: async (patch) => {
    const state = get();
    const nextSettings = normalizeLeagueSettings({ ...state.leagueSettings, ...patch });
    set({
      leagueSettings: nextSettings,
      toast: { message: '커스텀 리그 설정이 즉시 반영되었습니다.', tone: 'success' },
    });
    if (state.userTeamId) {
      await get().saveToSlot(0, '자동 저장 (AUTO)');
    }
  },

  applyLeaguePreset: async (preset) => {
    const state = get();
    const meta = LEAGUE_PRESETS[preset];
    set({
      leagueSettings: { ...meta.settings },
      toast: { message: `[${meta.label}] 리그 프리셋이 적용되었습니다.`, tone: 'success' },
    });
    if (state.userTeamId) {
      await get().saveToSlot(0, '자동 저장 (AUTO)');
    }
  },

  resetLeagueSettings: async () => {
    const state = get();
    set({
      leagueSettings: { ...DEFAULT_LEAGUE_SETTINGS },
      toast: { message: '리그 설정을 2026-27 NBA 표준 기본값으로 초기화했습니다.', tone: 'info' },
    });
    if (state.userTeamId) {
      await get().saveToSlot(0, '자동 저장 (AUTO)');
    }
  },

  commissionerEditPlayer: async (playerId, edit) => {
    const state = get();
    const res = applyCommissionerPlayerEdit({
      teams: state.teams,
      playerId,
      edit,
      season: state.season,
      currentDate: state.currentDate,
    });
    if (!res.updatedPlayer) {
      set({ toast: { message: '편집할 선수를 찾지 못했습니다.', tone: 'error' } });
      return false;
    }

    const logMsg = res.movedTeam
      ? `⚡ [God Mode 편집] ${res.updatedPlayer.name} (${res.fromTeamAbbr} → ${res.toTeamAbbr} 이적 · OVR ${res.updatedPlayer.ovr} · 연 ${formatMillions(res.updatedPlayer.salary)})`
      : `⚡ [God Mode 편집] ${res.updatedPlayer.name} (${res.toTeamAbbr} · OVR ${res.updatedPlayer.ovr} · 연 ${formatMillions(res.updatedPlayer.salary)} · ${res.updatedPlayer.contract})`;

    const log: ActivityLog = {
      id: `log-god-edit-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: logMsg,
    };

    set({
      teams: res.teams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `⚡ ${res.updatedPlayer.name} 커미셔너 편집 저장 완료!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  commissionerCreateProspect: async (input) => {
    const state = get();
    const draftYear = state.seasonStartYear + 1;
    const prospect = createCustomProspectObject(input, String(Date.now()));

    if (input.destination === 'draft_class') {
      const nextDraftClass = insertCustomProspectIntoDraftClass(
        state.upcomingDraftClass,
        prospect,
        input.targetDraftRank ?? 1
      );
      // Sync scouting board if initialized
      let nextScouting = state.scouting ? structuredClone(state.scouting) : null;
      if (nextScouting) {
        const freshInit = createInitialScoutingState(nextDraftClass, draftYear);
        nextScouting.reports[prospect.id] = freshInit.reports[prospect.id];
      }
      const log: ActivityLog = {
        id: `log-god-prospect-${Date.now()}`,
        date: state.currentDate,
        type: 'system',
        message: `⚡ [God Mode 유망주 생성] ${prospect.name} (${prospect.pos} · OVR ${prospect.ovr} · 실링 ${prospect.potential}) → ${draftYear} 드래프트 클래스 #${input.targetDraftRank ?? 1} 등록!`,
      };
      set({
        upcomingDraftClass: nextDraftClass,
        scouting: nextScouting,
        logs: [log, ...state.logs].slice(0, 200),
        toast: {
          message: `⚡ ${prospect.name} 유망주가 ${draftYear} 드래프트 클래스 #${input.targetDraftRank ?? 1}에 등록되었습니다!`,
          tone: 'success',
        },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return true;
    }

    if (input.destination === 'free_agents') {
      const fa = customProspectToFreeAgent(prospect, draftYear);
      const log: ActivityLog = {
        id: `log-god-fa-${Date.now()}`,
        date: state.currentDate,
        type: 'system',
        message: `⚡ [God Mode 선수 생성] ${fa.name} (${fa.pos} · OVR ${fa.ovr}) → FA 시장 즉시 등록!`,
      };
      set({
        freeAgents: [fa, ...state.freeAgents],
        logs: [log, ...state.logs].slice(0, 200),
        toast: { message: `⚡ ${fa.name} 선수가 FA 시장에 즉시 등록되었습니다!`, tone: 'success' },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return true;
    }

    // destination === 'team_roster'
    const targetTid = input.targetTeamId || state.userTeamId || state.teams[0]?.id;
    const nextTeams = structuredClone(state.teams);
    const destTeam = nextTeams.find((t) => t.id === targetTid);
    if (!destTeam) return false;

    const rookieSal = getRookieScaleSalary(Math.max(1, Math.min(30, input.targetDraftRank ?? 1)));
    const rawNewPlayer = prospectToPlayer(prospect, destTeam.abbr, 1, draftYear, rookieSal, 'rookie_scale_1r');
    const { player: newPlayer } = applyCollisionFreeJerseyNumber({
      player: rawNewPlayer,
      teamId: destTeam.id,
      existingRoster: destTeam.players,
      leagueRecords: state.leagueRecords,
    });
    newPlayer.contractHistory = [
      {
        season: state.season,
        date: state.currentDate,
        teamAbbr: destTeam.abbr,
        type: 'draft',
        summary: `[God Mode 커스텀 영입] ${destTeam.abbr} 즉시 입단 (${newPlayer.contract})`,
        annualSalary: newPlayer.salary,
      },
    ];
    destTeam.players.push(newPlayer);
    destTeam.payroll += newPlayer.salary;
    destTeam.teamOvr = computeTeamOvr(destTeam.players);

    const log: ActivityLog = {
      id: `log-god-roster-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `⚡ [God Mode 유망주 입단] ${newPlayer.name} (${newPlayer.pos} · OVR ${newPlayer.ovr}) → ${destTeam.name} 로스터 즉시 합류!`,
    };
    set({
      teams: nextTeams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `⚡ ${newPlayer.name} 선수가 ${destTeam.abbr} 로스터에 즉시 합류했습니다!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  commissionerUpdateCba: async (patch) => {
    const state = get();
    const nextCba = applyCommissionerCbaEdit(state.cba, patch);
    const log: ActivityLog = {
      id: `log-god-cba-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `⚡ [God Mode CBA 수정] 샐러리캡 ${formatMillions(nextCba.salaryCap)} · 사치세 ${formatMillions(nextCba.luxuryTax)} · 1st Apron ${formatMillions(nextCba.firstApron)} · 2nd Apron ${formatMillions(nextCba.secondApron)}`,
    };
    set({
      cba: nextCba,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `⚡ 리그 샐러리캡(${formatMillions(nextCba.salaryCap)}) & 에이프런 기준이 즉시 적용되었습니다!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  commissionerHealTeam: async (teamId) => {
    const state = get();
    const res = healAllPlayersOnTeam(state.teams, teamId);
    const team = res.teams.find((t) => t.id === teamId);
    const log: ActivityLog = {
      id: `log-god-heal-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `⚡ [God Mode 메디컬] ${team?.abbr ?? teamId} 선수단 전원 피로도 0% 초기화 및 부상 ${res.healedCount}명 즉시 완치!`,
    };
    set({
      teams: res.teams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `⚡ ${team?.abbr ?? teamId} 전원 부상 완치(${res.healedCount}명) & 피로도 0% 복구 완료!`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  commissionerForceTrade: async (proposal) => {
    const state = get();
    if (!state.leagueSettings.godMode || !state.leagueSettings.forceTrades) return;
    const { teams: nextTeams, record } = applyMultiTeamTrade(
      state.teams,
      proposal,
      state.currentDate,
      state.season,
      false,
      state.cba
    );
    const log: ActivityLog = {
      id: `log-god-trade-${Date.now()}`,
      date: state.currentDate,
      type: 'trade',
      message: `⚡ [God Mode 강제 트레이드] ${record.headline}`,
    };
    set({
      teams: nextTeams,
      leagueTrades: [record, ...state.leagueTrades].slice(0, 120),
      counterOfferDraft: null,
      logs: [log, ...state.logs].slice(0, 200),
      toast: { message: `⚡ God Mode 강제 트레이드 성사: ${record.headline}`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  commissionerSetSeasonGames: async (games) => {
    const state = get();
    const nextSettings = normalizeLeagueSettings({ ...state.leagueSettings, regularSeasonGames: games });
    const regPlayed = state.schedule.some((g) => !g.isPreseason && g.played);
    let nextSchedule = state.schedule;
    if (!regPlayed && games < 82) {
      // Trim regular-season non-cup games proportionally per team while keeping preseason & special events intact
      const countByTeam = new Map<string, number>();
      nextSchedule = state.schedule.filter((g) => {
        if (g.isPreseason || g.countsForStandings === false) return true;
        const hCnt = countByTeam.get(g.homeTeamId) ?? 0;
        const aCnt = countByTeam.get(g.awayTeamId) ?? 0;
        if (hCnt < games && aCnt < games) {
          countByTeam.set(g.homeTeamId, hCnt + 1);
          countByTeam.set(g.awayTeamId, aCnt + 1);
          return true;
        }
        return false;
      });
    } else if (!regPlayed && games === 82) {
      nextSchedule = generateSeasonScheduleBundle(state.teams, state.seasonStartYear * 100 + 7, state.seasonStartYear).schedule;
    }

    set({
      leagueSettings: nextSettings,
      schedule: nextSchedule,
      toast: {
        message: !regPlayed
          ? `⚡ 정규시즌 경기 수가 팀당 ${games}경기로 즉시 반영되었습니다!`
          : `⚡ 차기 시즌부터 정규시즌 ${games}경기 규정이 적용됩니다.`,
        tone: 'success',
      },
    });
    if (state.userTeamId) {
      await get().saveToSlot(0, '자동 저장 (AUTO)');
    }
  },

  // ================= PHASE 10B: DYNAMIC LEAGUE EXPANSION & CONTRACTION =================
  setExpansionModalOpen: (open) => {
    set({ expansionModalOpen: open });
  },

  startExpansionDraft: (newFranchises, realignmentMoves, takeOverTeamId) => {
    const state = get();
    if (newFranchises.length === 0) return;
    const draftState = createExpansionDraftState({
      existingTeams: state.teams,
      newFranchises,
      realignmentMoves,
      takeOverTeamId,
      maxProtectedPerTeam: 8,
      picksPerExpansionTeam: 14,
    });
    set({
      expansionDraft: draftState,
      lastContractionSummary: null,
      toast: {
        message: `확장 드래프트 준비 완료 — 8인 보호 명단을 확인·제출해 주세요!`,
        tone: 'info',
      },
    });
  },

  toggleUserProtectedPlayer: (playerId) => {
    const state = get();
    const draft = state.expansionDraft;
    if (!draft || draft.stage !== 'protect' || !state.userTeamId) return;
    const currentList = draft.protectionLists[state.userTeamId] ?? [];
    const exists = currentList.includes(playerId);
    let nextList: string[];
    if (exists) {
      nextList = currentList.filter((id) => id !== playerId);
    } else {
      if (currentList.length >= draft.maxProtectedPerTeam) {
        set({
          toast: {
            message: `최대 ${draft.maxProtectedPerTeam}명까지만 보호할 수 있습니다. 기존 보호 선수를 해제한 뒤 선택하세요.`,
            tone: 'error',
          },
        });
        return;
      }
      nextList = [...currentList, playerId];
    }
    set({
      expansionDraft: {
        ...draft,
        protectionLists: {
          ...draft.protectionLists,
          [state.userTeamId]: nextList,
        },
      },
    });
  },

  autoFillUserProtectionList: () => {
    const state = get();
    const draft = state.expansionDraft;
    if (!draft || draft.stage !== 'protect' || !state.userTeamId) return;
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const aiList = computeAiProtectionList(userTeam, draft.maxProtectedPerTeam);
    set({
      expansionDraft: {
        ...draft,
        protectionLists: {
          ...draft.protectionLists,
          [state.userTeamId]: aiList,
        },
      },
      toast: { message: `AI 추천 핵심 ${aiList.length}인 보호 명단이 자동 구성되었습니다.`, tone: 'success' },
    });
  },

  lockProtectionListsAndStartDraft: () => {
    const state = get();
    const draft = state.expansionDraft;
    if (!draft || draft.stage !== 'protect') return;
    set({
      expansionDraft: {
        ...draft,
        stage: 'draft',
      },
      toast: {
        message: `${state.teams.length}개 구단 보호 명단 마감! 확장 드래프트를 시작합니다.`,
        tone: 'success',
      },
    });
  },

  makeExpansionDraftPick: (playerId) => {
    const state = get();
    const draft = state.expansionDraft;
    if (!draft || draft.stage !== 'draft') return;
    const nextDraft = executeExpansionDraftPick(state.teams, draft, playerId);
    const lastPick = nextDraft.selections[nextDraft.selections.length - 1];
    set({
      expansionDraft: nextDraft,
      toast: lastPick
        ? {
            message: `[확장 #${lastPick.pickNumber}] ${lastPick.expansionTeamAbbr}, ${lastPick.fromTeamAbbr} ${lastPick.playerName} (${lastPick.pos}, OVR ${lastPick.ovr}) 지명!`,
            tone: lastPick.fromTeamId === state.userTeamId ? 'error' : 'info',
          }
        : state.toast,
    });
  },

  simNextExpansionPick: () => {
    const state = get();
    const draft = state.expansionDraft;
    if (!draft || draft.stage !== 'draft') return;
    const onClockId = draft.draftOrder[draft.currentPickIdx];
    if (!onClockId) {
      set({ expansionDraft: { ...draft, stage: 'complete' } });
      return;
    }
    const pool = getAvailableExpansionPool(state.teams, draft);
    const chosen = chooseAiExpansionPick(onClockId, draft, pool, state.cba);
    if (!chosen) {
      set({ expansionDraft: { ...draft, stage: 'complete' } });
      return;
    }
    const nextDraft = executeExpansionDraftPick(state.teams, draft, chosen.player.id);
    const lastPick = nextDraft.selections[nextDraft.selections.length - 1];
    set({
      expansionDraft: nextDraft,
      toast: lastPick
        ? {
            message: `[확장 #${lastPick.pickNumber}] ${lastPick.expansionTeamAbbr}, ${lastPick.fromTeamAbbr} ${lastPick.playerName} (OVR ${lastPick.ovr}) 지명`,
            tone: lastPick.fromTeamId === state.userTeamId ? 'error' : 'info',
          }
        : state.toast,
    });
  },

  simAllExpansionDraft: () => {
    const state = get();
    let draft = state.expansionDraft;
    if (!draft || draft.stage !== 'draft') return;
    let safety = 0;
    while (draft.stage === 'draft' && safety < 200) {
      safety += 1;
      const onClockId = draft.draftOrder[draft.currentPickIdx];
      if (!onClockId) {
        draft = { ...draft, stage: 'complete' };
        break;
      }
      const pool = getAvailableExpansionPool(state.teams, draft);
      const chosen = chooseAiExpansionPick(onClockId, draft, pool, state.cba);
      if (!chosen) {
        draft = { ...draft, stage: 'complete' };
        break;
      }
      draft = executeExpansionDraftPick(state.teams, draft, chosen.player.id);
    }
    const userLost = draft.selections.find((s) => s.fromTeamId === state.userTeamId);
    set({
      expansionDraft: draft,
      toast: {
        message: userLost
          ? `확장 드래프트 완료 (${draft.selections.length}명 지명) — 우리 구단 ${userLost.playerName}이(가) ${userLost.expansionTeamAbbr}로 이적했습니다.`
          : `확장 드래프트 전체 완료 (${draft.selections.length}명 지명)! 최종 확정 버튼을 눌러 리그에 반영하세요.`,
        tone: 'success',
      },
    });
  },

  finalizeExpansionDraft: async () => {
    const state = get();
    const draft = state.expansionDraft;
    if (!draft || draft.stage !== 'complete') return;

    const { teams: expandedRaw, createdTeamIds } = finalizeLeagueExpansion({
      existingTeams: state.teams,
      draftState: draft,
      cba: state.cba,
      season: state.season,
      currentDate: state.currentDate,
    });
    const nextTeams = expandedRaw.map((t) => ensureTeamLockerProfile(ensureTeamStaff(t)));

    const nextUserTeamId =
      draft.takeOverTeamId && createdTeamIds.includes(draft.takeOverTeamId)
        ? draft.takeOverTeamId
        : state.userTeamId;

    // Regenerate schedule & NBA Cup immediately if regular season hasn't started yet
    const regPlayed = state.schedule.some((g) => !g.isPreseason && g.played);
    let nextSchedule = state.schedule;
    let nextCup = state.nbaCup;
    if (!regPlayed) {
      const bundle = generateSeasonScheduleBundle(
        nextTeams,
        (state.seasonStartYear * 100 + nextTeams.length) % 100000,
        state.seasonStartYear
      );
      nextSchedule = bundle.schedule;
      nextCup = createInitialNbaCupState(state.season, bundle.cupGroups, state.seasonStartYear);
    }

    const activeUserTeam = nextTeams.find((t) => t.id === nextUserTeamId);
    const nextFrontOffice =
      activeUserTeam && nextUserTeamId !== state.userTeamId
        ? createInitialFrontOfficeState(activeUserTeam, nextTeams, state.cba, state.currentDate)
        : state.frontOffice;
    const nextLockerRoom =
      activeUserTeam && nextUserTeamId !== state.userTeamId
        ? createInitialLockerRoomState(activeUserTeam, state.season, state.currentDate)
        : state.lockerRoom;

    const newNames = draft.newFranchises.map((f) => `${f.name} (${f.abbr})`).join(', ');
    const moveSummary =
      draft.realignmentMoves.length > 0
        ? draft.realignmentMoves
            .map((m) => `${m.teamAbbr}: ${m.fromConference} → ${m.toConference}(${m.toDivision})`)
            .join(', ')
        : '컨퍼런스 이동 없음';

    const log: ActivityLog = {
      id: `log-expansion-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `[리그 확장 공식 확정 · ${nextTeams.length}구단 체제] 신생 구단 창단: ${newNames} | 재편: ${moveSummary}`,
    };
    const inboxMsg: InboxMessage = {
      id: `inbox-expansion-${Date.now()}`,
      date: state.currentDate,
      senderName: '아담 실버 · NBA 커미셔너 사무국',
      senderRole: '리그 사무국',
      category: 'owner',
      subject: `🏀 NBA 공식 ${nextTeams.length}구단 체제 출범 — ${newNames} 합류!`,
      body: `NBA 이사회가 만장일치로 리그 확장을 승인했습니다.\n\n• 신규 창단 구단: ${newNames}\n• 확장 드래프트 총 지명: ${draft.selections.length}명\n• 컨퍼런스 재편: ${moveSummary}\n• 일정 반영: ${!regPlayed ? `${nextTeams.length}구단 정규시즌 일정 & NBA 컵 조 편성 즉시 갱신 완료` : `차기 시즌부터 ${nextTeams.length}구단 전체 일정 적용`}`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'standings',
      quickLinkLabel: '재편된 순위표 확인',
    };

    set({
      teams: nextTeams,
      userTeamId: nextUserTeamId,
      schedule: nextSchedule,
      nbaCup: nextCup,
      frontOffice: nextFrontOffice,
      lockerRoom: nextLockerRoom,
      expansionDraft: null,
      expansionModalOpen: false,
      logs: [log, ...state.logs].slice(0, 200),
      inbox: [inboxMsg, ...state.inbox].slice(0, 80),
      toast: {
        message: `🏀 NBA ${nextTeams.length}구단 확장 완료! (${newNames})`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  cancelExpansionDraft: () => {
    set({ expansionDraft: null });
  },

  executeContraction: async (removeTeamIds, mode) => {
    const state = get();
    const filteredIds = removeTeamIds.filter((id) => id !== state.userTeamId);
    if (filteredIds.length === 0) {
      set({
        toast: { message: '현재 지휘 중인 구단은 축소할 수 없습니다. AI 구단을 선택해 주세요.', tone: 'error' },
      });
      return null;
    }
    const { teams: contractedTeams, freeAgents: nextFas, summary } = executeLeagueContraction({
      teams: state.teams,
      freeAgents: state.freeAgents,
      removeTeamIds: filteredIds,
      mode,
      season: state.season,
      currentDate: state.currentDate,
    });
    if (summary.removedTeamIds.length === 0) {
      set({
        toast: { message: '리그 최소 구단 수(20구단) 미만으로는 축소할 수 없습니다.', tone: 'error' },
      });
      return null;
    }

    const removedSet = new Set(summary.removedTeamIds);
    const regPlayed = state.schedule.some((g) => !g.isPreseason && g.played);
    let nextSchedule = state.schedule;
    let nextCup = state.nbaCup;

    if (!regPlayed) {
      const bundle = generateSeasonScheduleBundle(
        contractedTeams,
        (state.seasonStartYear * 100 + contractedTeams.length) % 100000,
        state.seasonStartYear
      );
      nextSchedule = bundle.schedule;
      nextCup = createInitialNbaCupState(state.season, bundle.cupGroups, state.seasonStartYear);
    } else {
      nextSchedule = state.schedule.filter(
        (g) => g.played || (!removedSet.has(g.homeTeamId) && !removedSet.has(g.awayTeamId))
      );
    }

    const moveSummary =
      summary.realignmentMoves.length > 0
        ? summary.realignmentMoves.map((m) => `${m.teamAbbr}: ${m.fromConference} → ${m.toConference}`).join(', ')
        : '컨퍼런스 이동 없음';

    const log: ActivityLog = {
      id: `log-contraction-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `[리그 축소 완료 · ${contractedTeams.length}구단 체제] 해산: ${summary.removedTeamNames.join(', ')} (${mode === 'dispersal_draft' ? '해산 드래프트' : 'FA 방출'} · ${summary.movedPlayersCount}명 처리)`,
    };
    const inboxMsg: InboxMessage = {
      id: `inbox-contraction-${Date.now()}`,
      date: state.currentDate,
      senderName: '아담 실버 · NBA 커미셔너 사무국',
      senderRole: '리그 사무국',
      category: 'owner',
      subject: `🏛️ NBA 리그 축소 단행 — ${contractedTeams.length}구단 체제 전환`,
      body: `리그 재편에 따라 ${summary.removedTeamNames.join(', ')} 구단이 해산되었습니다.\n\n• 선수 처리 방식: ${mode === 'dispersal_draft' ? `역순위 해산 드래프트 (${summary.dispersalPicks.length}명 배정)` : `전원 FA 시장 방출 (${summary.movedPlayersCount}명)`}\n• 컨퍼런스 재편: ${moveSummary}`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'standings',
      quickLinkLabel: '재편된 순위표 확인',
    };

    set({
      teams: contractedTeams,
      freeAgents: nextFas,
      schedule: nextSchedule,
      nbaCup: nextCup,
      lastContractionSummary: summary,
      logs: [log, ...state.logs].slice(0, 200),
      inbox: [inboxMsg, ...state.inbox].slice(0, 80),
      toast: {
        message: `🏛️ 리그 축소 완료! 현재 ${contractedTeams.length}구단 체제 (${summary.movedPlayersCount}명 처리)`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return summary;
  },

  // ================= PHASE 11A: TEAM BUSINESS, ARENA PRICING, FACILITIES & BROADCAST/SPONSOR =================
  updateTicketPrices: (general, vip) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const base =
      state.business && state.business.teamId === userTeam.id
        ? state.business
        : createInitialBusinessState(userTeam);
    const nextGen = Math.max(45, Math.min(220, Math.round(general)));
    const nextVip = Math.max(250, Math.min(1200, Math.round(vip)));
    set({
      business: {
        ...base,
        generalTicketPrice: nextGen,
        vipTicketPrice: nextVip,
      },
    });
  },

  optimizeTicketPrices: () => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const base =
      state.business && state.business.teamId === userTeam.id
        ? state.business
        : createInitialBusinessState(userTeam);
    const optimal = computeOptimalTicketPrices(userTeam, base, state.cba);
    set({
      business: {
        ...base,
        generalTicketPrice: optimal.generalTicketPrice,
        vipTicketPrice: optimal.vipTicketPrice,
      },
      toast: {
        message: `🎯 티켓 가격 자동 최적화 완료 (일반석 $${optimal.generalTicketPrice} / VIP $${optimal.vipTicketPrice})`,
        tone: 'success',
      },
    });
  },

  upgradeBusinessFacility: async (facility) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return false;
    const base =
      state.business && state.business.teamId === userTeam.id
        ? state.business
        : createInitialBusinessState(userTeam);
    const res = applyFacilityUpgrade(base, facility, state.currentDate);
    if (!res.upgraded) {
      set({
        toast: { message: res.reason ?? '시설 업그레이드에 실패했습니다.', tone: 'error' },
      });
      return false;
    }
    const log: ActivityLog = {
      id: `log-biz-upg-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `[구단 비즈니스 투자] ${res.label} 완료 (-${formatMillions(res.cost)})`,
    };
    set({
      business: res.business,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `🏟️ ${res.label} 완료! (-${formatMillions(res.cost)})`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  selectBusinessDeal: async (dealId) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return false;
    const base =
      state.business && state.business.teamId === userTeam.id
        ? state.business
        : createInitialBusinessState(userTeam);
    const res = signBusinessDeal(base, dealId);
    if (!res.signed || !res.deal) {
      set({
        toast: { message: res.reason ?? '계약 체결에 실패했습니다.', tone: 'error' },
      });
      return false;
    }
    const catLabel = res.deal.category === 'tv' ? '지역 중계권' : '유니폼/아레나 스폰서십';
    const log: ActivityLog = {
      id: `log-biz-deal-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `[${catLabel} 계약 체결] ${res.deal.partnerName} (연 ${formatMillions(res.deal.annualValue)} · ${res.deal.years}년)`,
    };
    set({
      business: res.business,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `📺 ${catLabel} 계약 체결: ${res.deal.partnerName} (연 ${formatMillions(res.deal.annualValue)})`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  // ================= PHASE 12A: MULTI-YEAR CAP, EXTENSIONS & TO/PO DECISIONS =================
  offerContractExtension: async (playerId, offer, options) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return false;

    const res = applyExtensionSigning({
      team: userTeam,
      playerId,
      cba: state.cba,
      currentSeasonStartYear: state.seasonStartYear,
      currentDate: state.currentDate,
      season: state.season,
      offer,
      roll: options?.agreedFromDialogue ? 0 : undefined,
    });

    const nextTeams = state.teams.map((t) => (t.id === userTeam.id ? res.team : t));
    const log: ActivityLog = {
      id: `log-ext-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: res.accepted ? `[연장 계약 체결] ${res.summaryMessage}` : `[연장 협상 결렬] ${res.summaryMessage}`,
    };

    set({
      teams: nextTeams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: res.accepted ? `✍️ ${res.summaryMessage}` : `❌ ${res.summaryMessage}`,
        tone: res.accepted ? 'success' : 'error',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return res.accepted;
  },

  decideTeamOption: async (playerId, targetSeasonStartYear, decision) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;

    const res = resolveTeamOptionDecision({
      team: userTeam,
      playerId,
      targetSeasonStartYear,
      decision,
      currentSeasonStartYear: state.seasonStartYear,
      currentDate: state.currentDate,
      season: state.season,
    });

    const nextTeams = state.teams.map((t) => (t.id === userTeam.id ? res.team : t));
    const log: ActivityLog = {
      id: `log-to-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `[팀 옵션 ${decision === 'exercised' ? '실행' : '거절'}] ${res.message}`,
    };

    set({
      teams: nextTeams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: decision === 'exercised' ? `✅ ${res.message}` : `✂️ ${res.message}`,
        tone: decision === 'exercised' ? 'success' : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  requestPlayerOptionDecision: async (playerId, targetSeasonStartYear) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return true;

    const res = resolvePlayerOptionDecision({
      team: userTeam,
      playerId,
      targetSeasonStartYear,
      cba: state.cba,
      currentSeasonStartYear: state.seasonStartYear,
      currentDate: state.currentDate,
      season: state.season,
    });

    const nextTeams = state.teams.map((t) => (t.id === userTeam.id ? res.team : t));
    const log: ActivityLog = {
      id: `log-po-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `[플레이어 옵션 ${res.optedIn ? '옵트인' : '옵트아웃'}] ${res.message}`,
    };

    set({
      teams: nextTeams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: res.optedIn ? `🛡️ ${res.message}` : `📢 ${res.message}`,
        tone: res.optedIn ? 'success' : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return res.optedIn;
  },

  setPreFaPlayerDecision: (playerId, decision) => {
    set((state) => ({
      preFaDecisions: {
        ...state.preFaDecisions,
        [playerId]: decision,
      },
    }));
  },

  applyOffseasonOptionDecisions: async ({ teamOptions, preFaDecisions, targetSeasonStartYear }) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;

    const newLogs: ActivityLog[] = [];

    // Case 1: Live July FA — apply QO / Bird rights renounce directly on active FA pool
    if (state.freeAgency) {
      let nextFAs = state.freeAgents;
      let changedCount = 0;

      for (const [faId, action] of Object.entries(preFaDecisions)) {
        const fa = nextFAs.find((f) => f.id === faId && f.prevTeamId === userTeam.id);
        if (!fa) continue;
        if (action === 'renounce' && !fa.renounced) {
          nextFAs = renouncePlayerBirdRights(nextFAs, userTeam.id, faId);
          changedCount += 1;
          newLogs.unshift({
            id: `log-prefa-ren-${faId}-${Date.now()}`,
            date: state.currentDate,
            type: 'system',
            message: `[버드권·캡 홀드 포기] ${userTeam.abbr} — ${fa.name} 캡 홀드 해제 완료`,
          });
        } else if (action === 'decline_qo' && fa.isRfa && fa.qoExtended) {
          nextFAs = toggleRfaQualifyingOffer(nextFAs, userTeam.id, faId);
          changedCount += 1;
          newLogs.unshift({
            id: `log-prefa-qo-${faId}-${Date.now()}`,
            date: state.currentDate,
            type: 'system',
            message: `[RFA QO 철회] ${userTeam.abbr} — ${fa.name} 퀄리파잉 오퍼 철회 → UFA 전환`,
          });
        }
      }

      set({
        freeAgents: nextFAs,
        logs: [...newLogs, ...state.logs].slice(0, 200),
        toast: {
          message:
            changedCount > 0
              ? `✅ 7월 FA 캡 홀드·QO 변경 ${changedCount}건이 구단 캡 시트에 즉시 반영되었습니다!`
              : '변경된 캡 홀드·QO 항목이 없습니다.',
          tone: changedCount > 0 ? 'success' : 'info',
        },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return;
    }

    // Case 2: Pre-FA (6/29 Option & QO Hub) — execute Team Options now + lock QO/Cap Hold decisions for July 1 rollover
    let updatedTeam = userTeam;
    let toApplied = 0;
    for (const [playerId, decision] of Object.entries(teamOptions)) {
      const res = resolveTeamOptionDecision({
        team: updatedTeam,
        playerId,
        targetSeasonStartYear,
        decision,
        currentSeasonStartYear: state.seasonStartYear,
        currentDate: state.currentDate,
        season: state.season,
      });
      if (res.team !== updatedTeam && !res.message.includes('존재하지 않습니다')) {
        updatedTeam = res.team;
        toApplied += 1;
        newLogs.unshift({
          id: `log-hub-to-${playerId}-${Date.now()}`,
          date: state.currentDate,
          type: 'signing',
          message: `[6/29 팀 옵션 ${decision === 'exercised' ? '실행' : '거절'}] ${res.message}`,
        });
      }
    }

    const nextPreFa: PreFaDecisionMap = {
      ...state.preFaDecisions,
      ...preFaDecisions,
    };
    const qOrRenCount = Object.values(nextPreFa).filter((v) => v !== 'keep').length;

    const summaryLog: ActivityLog = {
      id: `log-hub-apply-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `📅 [6/29 옵션·QO 마감 확정] ${updatedTeam.abbr} — 팀 옵션 ${toApplied}건 처리 · 7/1 FA QO/버드권 포기 예약 ${qOrRenCount}건 저장 완료`,
    };
    newLogs.unshift(summaryLog);

    const nextTeams = state.teams.map((t) => (t.id === updatedTeam.id ? updatedTeam : t));
    set({
      teams: nextTeams,
      preFaDecisions: nextPreFa,
      logs: [...newLogs, ...state.logs].slice(0, 200),
      toast: {
        message: `✅ 6/29 옵션·QO 결정 반영 완료! (팀 옵션 ${toApplied}건 · 7/1 캡 홀드 예약 ${qOrRenCount}건)`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  // ================= PHASE 9B & 12C: GM CAREER REVIEW, RIVAL OFFERS & PRESEASON REPORT =================
  openCareerReviewModal: () => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const fo =
      state.frontOffice ??
      createInitialFrontOfficeState(userTeam, state.teams, state.cba, state.currentDate);
    const review = evaluateSeasonEndCareer({
      season: state.season,
      team: userTeam,
      allTeams: state.teams,
      frontOffice: fo,
      business: state.business,
      playoffs: state.playoffs,
      cba: state.cba,
      career: state.gmCareer,
    });
    set({
      gmCareer: {
        ...state.gmCareer,
        pendingReview: review,
      },
      careerReviewModalOpen: true,
    });
  },

  closeCareerReviewModal: () => {
    set({ careerReviewModalOpen: false });
  },

  resolveGmCareerDecision: async (choice) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;

    const fo =
      state.frontOffice ??
      createInitialFrontOfficeState(userTeam, state.teams, state.cba, state.currentDate);
    const review =
      state.gmCareer.pendingReview ??
      evaluateSeasonEndCareer({
        season: state.season,
        team: userTeam,
        allTeams: state.teams,
        frontOffice: fo,
        business: state.business,
        playoffs: state.playoffs,
        cba: state.cba,
        career: state.gmCareer,
      });

    if (choice.action === 'stay' && review.verdict === 'fired') {
      set({
        toast: { message: '구단주로부터 경질 통보를 받았습니다. 타 구단 GM 이적 오퍼를 선택해 주세요.', tone: 'error' },
      });
      return;
    }

    const res = applyGmCareerDecision({
      career: state.gmCareer,
      review,
      choice,
    });

    if (res.switched && res.chosenOffer) {
      const newTeam = state.teams.find((t) => t.id === res.nextTeamId);
      if (!newTeam) return;
      const newFo = {
        ...createInitialFrontOfficeState(newTeam, state.teams, state.cba, state.currentDate),
        gmTrust: res.nextTrust,
        gmContractYears: res.nextContractYears,
        gmCareerSeasons: res.career.seasonsCompleted + 1,
      };
      const newLr = createInitialLockerRoomState(newTeam, state.season, state.currentDate);
      const newDev = createInitialDevelopmentState(newTeam, state.teams, state.schedule, state.currentDate);
      const newBiz = createInitialBusinessState(newTeam);
      const newMarket = createInitialDeadlineMarketState(
        state.teams,
        newTeam.id,
        state.season,
        state.currentDate,
        state.seasonStartYear
      );

      const log: ActivityLog = {
        id: `log-gm-switch-${Date.now()}`,
        date: state.currentDate,
        type: 'system',
        message: `[GM 구단 이적] ${userTeam.abbr} → ${newTeam.name} (${newTeam.abbr}) 단장 취임! (${res.chosenOffer.contractYears}년 · 연 ${formatMillions(res.chosenOffer.annualSalary)})`,
      };
      const inboxMsg: InboxMessage = {
        id: `msg-gm-switch-${Date.now()}`,
        date: state.currentDate,
        category: 'owner',
        senderName: `${newFo.ownerName} · ${newTeam.abbr} 구단주`,
        senderRole: '구단주',
        subject: `🤝 ${newTeam.name} 신임 단장 취임을 환영합니다!`,
        body: `${newTeam.name}의 새로운 단장으로 합류하신 것을 환영합니다.\n\n• 계약 조건: ${res.chosenOffer.contractYears}년 · 연봉 ${formatMillions(res.chosenOffer.annualSalary)}\n• 구단주 방침: ${newFo.ownerTitle}\n• 초기 신임도: ${res.nextTrust}/100\n\n새로운 로스터와 비즈니스·스카우팅 데스크가 모두 인계되었습니다.`,
        read: false,
        requiresAction: false,
        quickLinkTab: 'office',
        quickLinkLabel: '새 프런트 오피스 확인',
      };

      set({
        userTeamId: newTeam.id,
        gmCareer: res.career,
        careerReviewModalOpen: false,
        frontOffice: newFo,
        lockerRoom: newLr,
        development: newDev,
        business: newBiz,
        deadlineMarket: newMarket,
        userTradeBlockIds: [],
        preseasonReport: null,
        logs: [log, ...state.logs].slice(0, 200),
        inbox: [inboxMsg, ...state.inbox].slice(0, 80),
        toast: {
          message: `🤝 ${newTeam.name} (${newTeam.abbr}) 신임 GM으로 부임했습니다! (${res.chosenOffer.contractYears}년 연 ${formatMillions(res.chosenOffer.annualSalary)})`,
          tone: 'success',
        },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return;
    }

    // Staying with current team (renewal / retained / hot seat)
    const nextFo: FrontOfficeState = {
      ...fo,
      gmTrust: res.nextTrust,
      gmContractYears: res.nextContractYears,
      gmCareerSeasons: res.career.seasonsCompleted + 1,
    };
    const log: ActivityLog = {
      id: `log-gm-stay-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `[구단주 결산 완료 · 등급 ${review.overallGrade}] ${userTeam.abbr} 잔류 확정 (${res.nextContractYears}년 · 연 ${formatMillions(res.career.gmSalary)} · 신뢰도 ${res.nextTrust})`,
    };
    set({
      gmCareer: res.career,
      careerReviewModalOpen: false,
      frontOffice: nextFo,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `📋 ${userTeam.abbr} 구단주 결산 완료 (종합 ${review.overallGrade} · 재정 ${review.businessGrade}) — ${res.nextContractYears}년 계약 확정!`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  dismissPreseasonReport: () => {
    const state = get();
    if (!state.preseasonReport) return;
    set({
      preseasonReport: {
        ...state.preseasonReport,
        dismissed: true,
      },
    });
  },

  setPlayoffSeriesAdjustment: (seriesId, adjustmentId) => {
    const state = get();
    if (!state.playoffs || !state.userTeamId) return;
    const meta = getPlayoffAdjustmentMeta(adjustmentId);
    const updatedSeries = state.playoffs.series.map((s) => {
      if (s.id !== seriesId) return s;
      if (s.highSeedId === state.userTeamId) {
        return { ...s, highAdjustment: adjustmentId };
      }
      if (s.lowSeedId === state.userTeamId) {
        return { ...s, lowAdjustment: adjustmentId };
      }
      return s;
    });
    set({
      playoffs: {
        ...state.playoffs,
        series: updatedSeries,
      },
      toast: {
        message: `🎯 플레이오프 시리즈 전술 변경: [${meta.shortTitle}] 적용 완료!`,
        tone: 'info',
      },
    });
  },

  setPlayoffSeriesStarCoverage: (seriesId, coverage, smallBallClutch) => {
    const state = get();
    if (!state.playoffs || !state.userTeamId) return;
    const updatedSeries = state.playoffs.series.map((s) => {
      if (s.id !== seriesId) return s;
      if (s.highSeedId === state.userTeamId) {
        return {
          ...s,
          highStarCoverage: coverage,
          highSmallBallClutch:
            smallBallClutch !== undefined ? smallBallClutch : s.highSmallBallClutch,
        };
      }
      if (s.lowSeedId === state.userTeamId) {
        return {
          ...s,
          lowStarCoverage: coverage,
          lowSmallBallClutch:
            smallBallClutch !== undefined ? smallBallClutch : s.lowSmallBallClutch,
        };
      }
      return s;
    });
    set({
      playoffs: {
        ...state.playoffs,
        series: updatedSeries,
      },
      toast: {
        message: `🛡️ 에이스 수비 커버리지 및 클러치 라인업 세팅이 업데이트되었습니다.`,
        tone: 'info',
      },
    });
  },

  simSinglePlayoffGame: async (seriesId) => {
    const state = get();
    if (!state.playoffs) return;
    const target = state.playoffs.series.find((s) => s.id === seriesId);
    if (!target || target.winnerId) return;

    const nextDate = addDaysIso(state.currentDate, 2);
    const updatedTarget = simSinglePlayoffSeriesGame(
      target,
      state.teams,
      nextDate,
      state.userTeamId ?? undefined
    );
    const nextSeriesList = state.playoffs.series.map((s) =>
      s.id === seriesId ? updatedTarget : s
    );

    let nextRecords = state.leagueRecords ?? createInitialLeagueRecordsState();
    const extraLogs: ActivityLog[] = [];
    if (updatedTarget.lastGame) {
      const recRes = updateRecordsFromGameResult({
        state: nextRecords,
        result: updatedTarget.lastGame,
        season: state.season,
      });
      nextRecords = recRes.state;
      for (const br of recRes.brokenRecords) {
        extraLogs.push({
          id: `log-rec-po1-${br.key}-${Date.now()}`,
          date: nextDate,
          type: 'system',
          message: `🏆 [NBA 플레이오프 신기록!] ${br.holderName} (${br.teamAbbr}) — ${br.title} ${br.value}${br.unitLabel} 경신!`,
        });
      }
    }

    const gameNum = updatedTarget.highWins + updatedTarget.lowWins;
    const hi = state.teams.find((t) => t.id === updatedTarget.highSeedId);
    const lo = state.teams.find((t) => t.id === updatedTarget.lowSeedId);
    const scoreStr = updatedTarget.lastGame
      ? `${updatedTarget.lastGame.awayTeamId} ${updatedTarget.lastGame.awayScore} - ${updatedTarget.lastGame.homeScore} ${updatedTarget.lastGame.homeTeamId}`
      : '';
    const logMsg = `[${updatedTarget.label} G${gameNum}] ${scoreStr} (시리즈 ${hi?.abbr ?? updatedTarget.highSeedId} ${updatedTarget.highWins}-${updatedTarget.lowWins} ${lo?.abbr ?? updatedTarget.lowSeedId})`;

    // Phase 45: Accumulate official Playoff stats (1R~Finals) & trigger live PO milestone breaking news
    let nextPoPlayerStats = state.playoffs.playerStats;
    let nextPoProcessedIds = state.playoffs.processedGameIds;
    if (updatedTarget.lastGame) {
      const poAcc = accumulatePlayoffGameStats(
        nextPoPlayerStats,
        nextPoProcessedIds,
        updatedTarget.lastGame,
        updatedTarget.round
      );
      nextPoPlayerStats = poAcc.playerStats;
      nextPoProcessedIds = poAcc.processedGameIds;
    }

    const singlePoMed = applyPlayoffMedicalForGames({
      teams: state.teams,
      games: updatedTarget.lastGame ? [updatedTarget.lastGame] : [],
      userTeamId: state.userTeamId,
      season: state.season,
      injuryFrequency: state.leagueSettings.injuryFrequency,
      userTrainingLv: state.business?.trainingFacilityLevel ?? 2,
      newsFeed: state.newsFeed,
    });

    let nextNewsSinglePo = singlePoMed.newsFeed;
    const singlePoMilestoneInbox: InboxMessage[] = [];
    if (updatedTarget.round >= 1 && nextPoPlayerStats) {
      const singleMs = detectMilestoneOvertakesAndNews({
        teams: singlePoMed.teams,
        userTeamId: state.userTeamId,
        careerStats: state.careerStats,
        playerStats: state.playerStats,
        playoffStats: nextPoPlayerStats,
        seriesLabel: `${updatedTarget.label} G${gameNum}`,
        currentAwards: state.currentAwards,
        leagueRecords: nextRecords,
        season: state.season,
        date: nextDate,
      });
      if (singleMs.newOvertakes.length > 0) {
        nextRecords = singleMs.leagueRecords;
        nextNewsSinglePo = mergeNewsUpdates(nextNewsSinglePo, singleMs.newsBundle);
        singlePoMilestoneInbox.push(...singleMs.newsBundle.inboxMessages);
        extraLogs.unshift(...singleMs.logs);
      }
    }

    set({
      currentDate: nextDate,
      teams: singlePoMed.teams,
      playoffs: {
        ...state.playoffs,
        series: nextSeriesList,
        playerStats: nextPoPlayerStats,
        processedGameIds: nextPoProcessedIds,
      },
      leagueRecords: nextRecords,
      newsFeed: nextNewsSinglePo,
      inbox: [...singlePoMilestoneInbox, ...singlePoMed.inbox, ...state.inbox].slice(0, 80),
      activeBoxScore: updatedTarget.lastGame ?? state.activeBoxScore,
      logs: [
        ...singlePoMed.logs,
        ...extraLogs,
        { id: `log-po-g-${seriesId}-${gameNum}-${Date.now()}`, date: nextDate, type: 'game' as const, message: logMsg },
        ...state.logs,
      ].slice(0, 200),
      toast: {
        message: updatedTarget.winnerId
          ? `🏆 ${updatedTarget.label} 종료! 시리즈 승자 확정 (${updatedTarget.winnerId})`
          : `🏀 ${logMsg}`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  retireJerseyForUserTeam: async (input) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return false;
    const baseRecords = state.leagueRecords ?? createInitialLeagueRecordsState();
    const res = retireFranchiseJersey({
      state: baseRecords,
      teamId: userTeam.id,
      teamAbbr: userTeam.abbr,
      jerseyNumber: input.jerseyNumber,
      playerName: input.playerName,
      playerId: input.playerId,
      season: state.season,
      honorsLabel: input.honorsLabel,
      dedicationNote: input.dedicationNote,
    });
    if (!res.added) {
      set({
        toast: { message: res.error ?? '영구결번 등록에 실패했습니다.', tone: 'error' },
      });
      return false;
    }

    const log: ActivityLog = {
      id: `log-retire-jersey-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `🏛️ [${userTeam.abbr} 구단 영구결번 헌액] #${res.added.jerseyNumber} ${res.added.playerName} — ${res.added.honorsLabel}`,
    };
    const inboxMsg: InboxMessage = {
      id: `msg-retire-jersey-${Date.now()}`,
      date: state.currentDate,
      category: 'media',
      senderName: `${userTeam.name} 홍보실`,
      senderRole: '프랜차이즈 공식 발표',
      subject: `🏛️ ${userTeam.abbr} #${res.added.jerseyNumber} ${res.added.playerName} 영구결번 식전 행사 완료!`,
      body: `${userTeam.name} 홈 아레나 천장에 #${res.added.jerseyNumber} ${res.added.playerName} 선수의 영구결번 배너가 영구 헌액되었습니다.\n\n• 주요 업적: ${res.added.honorsLabel}\n• 헌정 문구: ${res.added.dedicationNote}\n• 헌액 시즌: ${res.added.retiredSeason}`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'archive',
      quickLinkLabel: '영구결번실 보기',
    };

    const jerseyCeremony = buildJerseyRetirementCeremony({
      jersey: res.added,
      team: userTeam,
      currentDate: state.currentDate,
    });

    const collisionRes = resolveJerseyCollisionsAfterRetirement({
      team: userTeam,
      retiredNumber: res.added.jerseyNumber,
      honoreePlayerId: res.added.playerId,
      leagueRecords: res.state,
    });
    const nextTeams =
      collisionRes.reassignments.length > 0
        ? state.teams.map((t) => (t.id === userTeam.id ? collisionRes.team : t))
        : state.teams;
    const extraLogs: ActivityLog[] = collisionRes.reassignments.map((r, idx) => ({
      id: `log-jersey-reassign-${Date.now()}-${idx}`,
      date: state.currentDate,
      type: 'system',
      message: `👕 [등번호 자동 충돌 방지] ${userTeam.abbr} ${r.playerName}: #${r.previousNumber} → #${r.newNumber} (${r.reason})`,
    }));

    set({
      teams: nextTeams,
      leagueRecords: res.state,
      activeCeremony: jerseyCeremony,
      logs: [log, ...extraLogs, ...state.logs].slice(0, 200),
      inbox: [inboxMsg, ...state.inbox].slice(0, 80),
      toast: {
        message: `🏛️ ${userTeam.abbr} #${res.added.jerseyNumber} ${res.added.playerName} 영구결번 세리머니가 시작됩니다!`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  markNewsArticleRead: (articleId) => {
    const state = get();
    set({
      newsFeed: {
        ...state.newsFeed,
        articles: state.newsFeed.articles.map((a) =>
          a.id === articleId ? { ...a, read: true } : a
        ),
        lastReadNewsDate: state.currentDate,
      },
    });
  },

  toggleBookmarkNewsArticle: (articleId) => {
    const state = get();
    set({
      newsFeed: {
        ...state.newsFeed,
        articles: state.newsFeed.articles.map((a) =>
          a.id === articleId ? { ...a, bookmarked: !a.bookmarked } : a
        ),
      },
    });
  },

  markAllNewsRead: () => {
    const state = get();
    set({
      newsFeed: {
        ...state.newsFeed,
        articles: state.newsFeed.articles.map((a) => ({ ...a, read: true })),
        lastReadNewsDate: state.currentDate,
      },
      toast: { message: 'NBA 뉴스룸의 모든 기사를 읽음 처리했습니다.', tone: 'info' },
    });
  },

  runLasVegasSummerLeague: async () => {
    const state = get();
    if (!state.offseason) {
      set({ toast: { message: '드래프트 진행 이후 라스베이거스 서머리그를 시뮬레이션할 수 있습니다.', tone: 'error' } });
      return;
    }
    const sl = simulateLasVegasSummerLeague({
      teams: state.teams,
      offseason: state.offseason,
      userTeamId: state.userTeamId,
    });

    // Refine drafted rookies' scouting trajectory notes qualitatively (no hidden POT exposure)
    const nextTeams = structuredClone(state.teams);
    if (state.userTeamId && sl.userRookieReports.length > 0) {
      const ut = nextTeams.find((t) => t.id === state.userTeamId);
      if (ut) {
        for (const rep of sl.userRookieReports) {
          const pl = ut.players.find((p) => p.id === rep.playerId);
          if (pl?.rookieMeta) {
            pl.rookieMeta.currentEstimate = rep.ceilingRefinement;
            pl.rookieMeta.trajectoryNote = `[서머리그 검증] ${rep.scoutingVerdict}`;
          }
        }
      }
    }

    const log: ActivityLog = {
      id: `log-sl-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: `☀️ [${sl.draftYear} 라스베이거스 서머리그 종료] 우승: ${sl.championTeamAbbr} · MVP: ${sl.mvpName} (${sl.mvpTeamId}, ${sl.mvpStatLine})`,
    };
    const inboxMsg: InboxMessage = {
      id: `msg-sl-${Date.now()}`,
      date: state.currentDate,
      category: 'scouting',
      senderName: '스카우팅 디렉터',
      senderRole: '라스베이거스 서머리그 종합 리포트',
      subject: `☀️ ${sl.draftYear} 서머리그 결산 — 우승 ${sl.championTeamAbbr} · MVP ${sl.mvpName}`,
      body:
        `라스베이거스 서머리그 5경기 토너먼트가 종료되었습니다.\n\n` +
        `• 우승팀: ${sl.championTeamAbbr}\n` +
        `• 서머리그 MVP: ${sl.mvpName} (${sl.mvpTeamId}) — ${sl.mvpStatLine}\n` +
        (sl.userRookieReports.length > 0
          ? `\n[자팀 신인 실전 스카우팅 검증]\n` +
            sl.userRookieReports
              .map((r) => `• #${r.pickNumber} ${r.name} (${r.pos}): ${r.ppg}득점 ${r.rpg}리바 ${r.apg}어시 (FG ${r.fgPct}%) — ${r.scoutingVerdict}`)
              .join('\n')
          : '\n이번 드래프트 자팀 합류 신인은 서머리그 로스터에서 휴식·비공개 훈련을 진행했습니다.'),
      read: false,
      requiresAction: false,
      quickLinkTab: 'offseason',
      quickLinkLabel: '서머리그 결과 보기',
    };

    set({
      teams: nextTeams,
      offseason: {
        ...state.offseason,
        summerLeague: sl,
      },
      logs: [log, ...state.logs].slice(0, 200),
      inbox: [inboxMsg, ...state.inbox].slice(0, 80),
      toast: {
        message: `☀️ 서머리그 완료! 우승 ${sl.championTeamAbbr} · MVP ${sl.mvpName}`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  signRookieScaleDeal: async (playerId, scalePct) => {
    const state = get();
    if (!state.userTeamId || !state.offseason) return false;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return false;

    const deals = state.offseason.pendingRookieScaleDeals ?? [];
    let deal = deals.find((d) => d.playerId === playerId);
    if (!deal) {
      const pl = state.teams[teamIdx].players.find((p) => p.id === playerId);
      const pickNum = pl?.rookieMeta?.draftPick ?? 15;
      if (!pl || pickNum > 30) return false;
      deal = buildPendingRookieScaleOffer({
        player: pl,
        pickNumber: pickNum,
        draftYear: state.offseason.draftYear,
        capGrowthMult: state.cba.salaryCap / 164_961_000,
      });
    }

    const res = applyRookieScaleContractSigning({
      team: state.teams[teamIdx],
      deal,
      scalePct,
      cba: state.cba,
      currentDate: state.currentDate,
    });
    if (res.error) {
      set({ toast: { message: res.error, tone: 'error' } });
      return false;
    }

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = res.team;
    const nextDeals = deals.some((d) => d.playerId === playerId)
      ? deals.map((d) => (d.playerId === playerId ? res.updatedDeal : d))
      : [...deals, res.updatedDeal];

    const log: ActivityLog = {
      id: `log-rs-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `[1R 루키 스케일 확정] ${res.team.abbr} — #${deal.pickNumber} ${deal.playerName} (${res.terms.scalePct}% · 1년차 ${formatMillions(res.terms.year1Salary)} · 2+2 TO)`,
    };

    set({
      teams: nextTeams,
      offseason: {
        ...state.offseason,
        pendingRookieScaleDeals: nextDeals,
      },
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `✍️ ${deal.playerName} 1R 루키 스케일 ${res.terms.scalePct}% 확정! (${formatMillions(res.terms.year1Salary)} / 2+2 TO)`,
        tone: res.terms.scalePct >= 100 ? 'success' : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  stashUserDraftedRookie: async (playerId) => {
    const state = get();
    if (!state.userTeamId || !state.offseason) return false;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return false;

    const pl = state.teams[teamIdx].players.find((p) => p.id === playerId);
    if (!pl) return false;

    const sel = state.offseason.selections.find(
      (s) => s.teamId === state.userTeamId && s.prospect.name === pl.name
    );
    const pickNumber = sel?.pickNumber ?? pl.rookieMeta?.draftPick ?? 35;
    const round: 1 | 2 = pickNumber <= 30 ? 1 : 2;

    const res = stashRosteredRookie({
      team: state.teams[teamIdx],
      playerId,
      draftYear: state.offseason.draftYear,
      pickNumber,
      round,
      originHint: sel?.prospect.origin,
    });
    if (res.error || !res.right) {
      set({ toast: { message: res.error ?? '해외 스태시 전환에 실패했습니다.', tone: 'error' } });
      return false;
    }

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = res.team;
    const nextDeals = (state.offseason.pendingRookieScaleDeals ?? []).filter(
      (d) => d.playerId !== playerId
    );

    const log: ActivityLog = {
      id: `log-stash-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `✈️ [해외 스태시 권리 보관] ${res.team.abbr} — ${pl.name} (#${pickNumber}) → ${res.right.overseasLeague} 파견 (캡 $0 · 로스터 슬롯 확보)`,
    };

    set({
      teams: nextTeams,
      offseason: {
        ...state.offseason,
        pendingRookieScaleDeals: nextDeals,
      },
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `✈️ ${pl.name} 해외 드래프트-앤-스태시 보관 완료 (${res.right.overseasLeague} · 캡 $0)`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  callUpStashedPlayer: async (stashId) => {
    const state = get();
    if (!state.userTeamId) return false;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return false;

    const res = callUpStashedRight({
      team: state.teams[teamIdx],
      stashId,
      cba: state.cba,
      seasonStartYear: state.seasonStartYear,
      currentDate: state.currentDate,
    });
    if (res.error || !res.calledUpPlayer) {
      set({ toast: { message: res.error ?? '콜업에 실패했습니다.', tone: 'error' } });
      return false;
    }

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = res.team;
    const log: ActivityLog = {
      id: `log-callup-${Date.now()}`,
      date: state.currentDate,
      type: 'signing',
      message: `🛬 [해외 스태시 NBA 콜업] ${res.team.abbr} — ${res.calledUpPlayer.name} (OVR ${res.calledUpPlayer.ovr}, ${res.calledUpPlayer.contract}) 정식 합류!`,
    };

    set({
      teams: nextTeams,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: `🛬 ${res.calledUpPlayer.name} NBA 정식 콜업 완료! (${res.calledUpPlayer.contract})`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  resolvePlayerRolePromise: async (playerId, resolution) => {
    const state = get();
    if (!state.userTeamId) return false;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return false;

    const team = state.teams[teamIdx];
    const baseLr =
      state.lockerRoom ?? createInitialLockerRoomState(team, state.season, state.currentDate);

    const res = resolveRolePromiseMeeting({
      team,
      lockerRoom: baseLr,
      playerId,
      resolution,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
    });

    const nextTeams = [...state.teams];
    nextTeams[teamIdx] = res.team;
    const log: ActivityLog = {
      id: `log-role-promise-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: res.summary,
    };

    set({
      teams: nextTeams,
      lockerRoom: res.lockerRoom,
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: res.summary,
        tone: res.success ? 'success' : 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return res.success;
  },

  // ================= PHASE 33~35: 전면 대화형 협상 · 면담 & 에이전트/캡 플래너 연동 액션 =================
  openNegotiationDialogue: (req) => {
    const state = get();
    if (!state.userTeamId) return false;
    const world: DialogueWorldContext = {
      teams: state.teams,
      userTeamId: state.userTeamId,
      freeAgents: state.freeAgents,
      freeAgency: state.freeAgency,
      offseason: state.offseason,
      deadlineMarket: state.deadlineMarket,
      frontOffice: state.frontOffice,
      business: state.business,
      cba: state.cba,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
      leagueSettings: state.leagueSettings,
      agentNetwork: state.agentNetwork,
    };
    const created = createNegotiationDialogueSession(req, world);
    if (!created.session) {
      set({ toast: { message: created.error ?? '협상실을 열 수 없습니다.', tone: 'error' } });
      return false;
    }

    const activeCd = getActiveDialogueCooldown(
      state.dialogueCooldowns,
      created.session.cooldownKey,
      state.currentDate
    );
    if (activeCd) {
      set({
        toast: {
          message: `⏳ ${activeCd.targetName} 협상 쿨다운 중입니다 (${activeCd.untilDate} 이후 재협상 가능 · 사유: ${activeCd.reason})`,
          tone: 'error',
        },
      });
      return false;
    }

    set({ activeDialogue: created.session, dialogueBusy: false });
    return true;
  },

  patchDialogueTerms: (patch) => {
    const state = get();
    if (!state.activeDialogue || !state.userTeamId || state.activeDialogue.status !== 'active') return;
    const world: DialogueWorldContext = {
      teams: state.teams,
      userTeamId: state.userTeamId,
      freeAgents: state.freeAgents,
      freeAgency: state.freeAgency,
      offseason: state.offseason,
      deadlineMarket: state.deadlineMarket,
      frontOffice: state.frontOffice,
      business: state.business,
      cba: state.cba,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
      leagueSettings: state.leagueSettings,
      agentNetwork: state.agentNetwork,
    };
    const next = updateDialogueLiveTerms(state.activeDialogue, patch, world);
    set({ activeDialogue: next });
  },

  applyDialogueCounterOffer: () => {
    const state = get();
    if (!state.activeDialogue || !state.userTeamId || state.activeDialogue.status !== 'active') return;
    const world: DialogueWorldContext = {
      teams: state.teams,
      userTeamId: state.userTeamId,
      freeAgents: state.freeAgents,
      freeAgency: state.freeAgency,
      offseason: state.offseason,
      deadlineMarket: state.deadlineMarket,
      frontOffice: state.frontOffice,
      business: state.business,
      cba: state.cba,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
      leagueSettings: state.leagueSettings,
      agentNetwork: state.agentNetwork,
    };
    const next = applyCounterOfferToSession(state.activeDialogue, world);
    set({ activeDialogue: next });
  },

  sendDialogueMessage: async (text) => {
    const state = get();
    if (!state.activeDialogue || !state.userTeamId || state.dialogueBusy) return;
    if (state.activeDialogue.status !== 'active') return;
    const trimmed = text.trim();
    if (!trimmed) return;

    const world: DialogueWorldContext = {
      teams: state.teams,
      userTeamId: state.userTeamId,
      freeAgents: state.freeAgents,
      freeAgency: state.freeAgency,
      offseason: state.offseason,
      deadlineMarket: state.deadlineMarket,
      frontOffice: state.frontOffice,
      business: state.business,
      cba: state.cba,
      currentDate: state.currentDate,
      seasonStartYear: state.seasonStartYear,
      leagueSettings: state.leagueSettings,
      agentNetwork: state.agentNetwork,
    };

    const res = processDialogueUserTurn({
      session: state.activeDialogue,
      text: trimmed,
      world,
    });

    const nextCooldowns = { ...state.dialogueCooldowns };
    let nextAgentNetwork = state.agentNetwork;
    if (res.shouldRecordCooldown) {
      nextCooldowns[res.session.cooldownKey] = createDialogueCooldown({
        key: res.session.cooldownKey,
        domain: res.session.domain,
        targetName: res.session.targetName,
        currentDate: state.currentDate,
        days: res.session.cooldownDaysOnFail,
        reason: '협상 결렬',
      });
      if (res.session.liveTerms.agencyId) {
        nextAgentNetwork = recordAgencyRelationshipEvent(state.agentNetwork, {
          agencyId: res.session.liveTerms.agencyId,
          date: state.currentDate,
          delta: -8,
          playerName: res.session.targetName.split('(')[0]?.trim() || res.session.targetName,
          domain: res.session.domain,
          reason: `${res.session.domainLabel} 협상 결렬 (재협상 쿨다운 발생)`,
          outcome: 'walked_away',
        });
      }
    }

    const llmConfig = state.leagueSettings.llmDialogueAdapter;
    const wantsLlm = Boolean(llmConfig?.enabled);

    set({
      activeDialogue: res.session,
      dialogueCooldowns: nextCooldowns,
      agentNetwork: nextAgentNetwork,
      dialogueBusy: wantsLlm,
    });

    if (wantsLlm && res.localReply) {
      const enhanced = await maybeEnhanceDialogueReplyWithLlm({
        config: llmConfig,
        session: res.session,
        gmMessage: trimmed,
        localReply: res.localReply,
        outcomeHint: res.outcomeHint,
      });
      const latest = get().activeDialogue;
      if (latest && latest.id === res.session.id) {
        if (enhanced.usedLlm && latest.messages.length > 0) {
          const updatedMsgs = [...latest.messages];
          const lastIdx = updatedMsgs.length - 1;
          if (updatedMsgs[lastIdx].sender === 'counterparty') {
            updatedMsgs[lastIdx] = {
              ...updatedMsgs[lastIdx],
              text: enhanced.text,
              usedLlm: true,
            };
          }
          set({
            activeDialogue: { ...latest, messages: updatedMsgs },
            dialogueBusy: false,
          });
        } else {
          set({ dialogueBusy: false });
        }
      } else {
        set({ dialogueBusy: false });
      }
    }
  },

  finalizeDialogueAgreement: async () => {
    const state = get();
    const dlg = state.activeDialogue;
    if (!dlg || dlg.status !== 'agreed' || dlg.finalActionApplied) return false;
    if (!dlg.liveTerms.cbaValid) {
      set({
        toast: {
          message: dlg.liveTerms.cbaWarnings[0] ?? 'CBA 규정 조건을 충족해야 최종 확정할 수 있습니다.',
          tone: 'error',
        },
      });
      return false;
    }

    let ok = false;
    const lt = dlg.liveTerms;
    if (dlg.domain === 'fa_negotiation') {
      ok = await get().submitFaOffer({
        faId: dlg.targetId,
        years: lt.years ?? 2,
        firstYearSalary: lt.firstYearSalary ?? state.cba.vetMinCapHit,
        option: lt.option ?? 'none',
        hasNtc: Boolean(lt.hasNtc),
        exceptionUsed: lt.exceptionUsed ?? 'vet_min',
        rolePromise: lt.rolePromise,
        agreedFromDialogue: true,
      });
    } else if (dlg.domain === 'sign_and_trade' && lt.sntProposal) {
      ok = await get().submitSignAndTrade(lt.sntProposal, { agreedFromDialogue: true });
    } else if (dlg.domain === 'contract_extension') {
      ok = await get().offerContractExtension(
        dlg.targetId,
        {
          years: lt.years ?? 3,
          firstYearSalary: lt.firstYearSalary ?? state.cba.vetMinCapHit,
          option: lt.option ?? 'none',
          hasNtc: Boolean(lt.hasNtc),
        },
        { agreedFromDialogue: true }
      );
    } else if (dlg.domain === 'rookie_scale') {
      ok = await get().signRookieScaleDeal(dlg.targetId, lt.rookieScalePct ?? 120);
    } else if (dlg.domain === 'buyout') {
      if (lt.buyoutMode === 'market_sign') {
        await get().signBuyoutPlayer(dlg.targetId);
        ok = get().toast?.tone !== 'error';
      } else {
        await get().negotiatePlayerBuyout(dlg.targetId, lt.buyoutGivebackPct ?? 20);
        ok = get().toast?.tone !== 'error';
      }
    } else if (dlg.domain === 'trade_negotiation' && lt.tradeProposal) {
      await get().executeMultiTeamTrade(lt.tradeProposal);
      ok = get().toast?.tone !== 'error';
    } else if (dlg.domain === 'draft_trade' && lt.draftTradeProposal) {
      ok = await get().executeDraftNightTrade(lt.draftTradeProposal, { agreedFromDialogue: true });
    } else if (dlg.domain === 'player_meeting' && lt.meetingTopic && lt.selectedChoice) {
      await get().holdPlayerMeeting(lt.meetingTopic, lt.selectedChoice);
      // Phase 35-B: If this was a Playoff Pre-Game Locker Room Tactical Briefing, apply next-game boost!
      if (lt.playoffSeriesId) {
        const cur = get();
        if (cur.playoffs) {
          const isSupportive = lt.selectedChoice.tone === 'supportive';
          const offBonus = isSupportive ? 1.4 : 0.9;
          const defBonus = isSupportive ? 1.0 : 1.3;
          const updatedSeries = cur.playoffs.series.map((s) => {
            if (s.id !== lt.playoffSeriesId) return s;
            const nextGame = s.highWins + s.lowWins + 1;
            return {
              ...s,
              userBriefingBoost: {
                gameNumber: nextGame,
                offBonus,
                defBonus,
                moraleBoost: isSupportive ? 5 : 3,
                note: `경기 전 전술 브리핑 완료 (공격 +${offBonus.toFixed(1)} · 수비 +${defBonus.toFixed(1)})`,
              },
            };
          });
          set({
            playoffs: { ...cur.playoffs, series: updatedSeries },
            toast: {
              message: `🔥 플레이오프 경기 전 라커룸 전술 브리핑 완료! 다음 경기 공수 시너지가 적용됩니다.`,
              tone: 'success',
            },
          });
        }
      }
      ok = true;
    } else if (dlg.domain === 'role_promise_meeting') {
      ok = await get().resolvePlayerRolePromise(
        dlg.targetId,
        lt.rolePromiseResolution ?? 'renegotiate_role'
      );
    } else if (dlg.domain === 'press_conference' && lt.selectedChoice) {
      await get().answerPressConference(lt.selectedChoice);
      ok = true;
    } else if (dlg.domain === 'owner_budget' && lt.ownerBudgetContext) {
      ok = await get().requestOwnerBudgetException(
        lt.ownerBudgetContext.projectedPayroll,
        lt.ownerBudgetContext.context,
        lt.ownerBudgetContext.dealLabel,
        { agreedFromDialogue: true }
      );
    } else if (dlg.domain === 'staff_interview' && lt.staffCandidate) {
      const negotiated = {
        salary: lt.firstYearSalary ?? lt.staffCandidate.salary,
        yearsLeft: lt.years ?? lt.staffCandidate.yearsLeft,
        hasBuyoutClause: Boolean(lt.staffBuyoutClause),
      };
      if (lt.staffCandidate.role === 'head_coach') {
        await get().hireHeadCoach(lt.staffCandidate.id, negotiated);
      } else {
        await get().hireStaffMember(lt.staffCandidate.id, negotiated);
      }
      ok = get().toast?.tone !== 'error';
    } else if (dlg.domain === 'inbox_event' && lt.inboxEventRef && lt.selectedChoice) {
      if (lt.inboxEventRef.source === 'inbox' && lt.inboxEventRef.messageId) {
        await get().resolveInboxAction(lt.inboxEventRef.messageId, lt.selectedChoice);
      } else {
        await get().resolveNarrativeChoice(lt.selectedChoice);
      }
      ok = true;
    }

    if (ok) {
      const latest = get();
      const entry = buildDialogueTranscript({ ...dlg, finalActionApplied: true }, latest.currentDate);
      let nextAgentNetwork = latest.agentNetwork;

      // Phase 35-A: Persist long-term agency relationship reputation on deal finalization
      if (lt.agencyId) {
        let delta = 5;
        let reason = `${dlg.domainLabel} 공식 합의 성사`;
        if (dlg.domain === 'rookie_scale') {
          const pct = lt.rookieScalePct ?? 120;
          if (pct >= 120) {
            delta = 10;
            reason = '1R 루키 스케일 120% 풀 예우 계약 체결 (+10 신뢰)';
          } else if (pct < 95) {
            delta = -8;
            reason = `1R 루키 스케일 ${pct}% 저가 압박 계약 (-8 신뢰)`;
          } else {
            delta = 3;
            reason = `1R 루키 스케일 ${pct}% 계약 완료`;
          }
        } else if (lt.option === 'PO' || lt.hasNtc) {
          delta = 7;
          reason = `${dlg.domainLabel} (PO/NTC 선수 권익 존중 합의)`;
        }
        nextAgentNetwork = recordAgencyRelationshipEvent(latest.agentNetwork, {
          agencyId: lt.agencyId,
          date: latest.currentDate,
          delta,
          playerName: dlg.targetName.split('(')[0]?.trim() || dlg.targetName,
          domain: dlg.domain,
          reason,
          outcome: 'agreed',
        });
      }

      set({
        activeDialogue: null,
        dialogueBusy: false,
        agentNetwork: nextAgentNetwork,
        dialogueTranscripts: [entry, ...latest.dialogueTranscripts].slice(0, 60),
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
    }
    return ok;
  },

  closeDialogueSession: () => {
    const state = get();
    const dlg = state.activeDialogue;
    if (!dlg) return;
    const nextTranscripts =
      dlg.turn > 0
        ? [buildDialogueTranscript(dlg, state.currentDate), ...state.dialogueTranscripts].slice(0, 60)
        : state.dialogueTranscripts;
    set({
      activeDialogue: null,
      dialogueBusy: false,
      dialogueTranscripts: nextTranscripts,
    });
  },

  // ================= PHASE 35-E: 트레이드 머신 ↔ 5개년 캡 플래너 & 시나리오 북마크 =================
  openTradeInFiveYearPlanner: (proposal, label) => {
    set({
      pendingPlannerTrade: { proposal: structuredClone(proposal), label },
      financeInitialSubTab: 'planner',
      activeTab: 'finance',
      toast: {
        message: `📈 트레이드 패키지(${label})를 5개년 사치세·캡 플래너로 연동했습니다!`,
        tone: 'info',
      },
    });
  },

  clearPendingPlannerTrade: () => {
    set({ pendingPlannerTrade: null });
  },

  clearFinanceInitialSubTab: () => {
    set({ financeInitialSubTab: null });
  },

  saveCapPlanBookmark: (bookmark) => {
    const state = get();
    const filtered = state.savedCapPlanScenarios.filter((b) => b.id !== bookmark.id);
    const next = [bookmark, ...filtered].slice(0, 3);
    set({
      savedCapPlanScenarios: next,
      toast: {
        message: `💾 5개년 캡 시나리오 북마크 "${bookmark.name}" 저장 완료! (${next.length}/3)`,
        tone: 'success',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  deleteCapPlanBookmark: (bookmarkId) => {
    const state = get();
    const next = state.savedCapPlanScenarios.filter((b) => b.id !== bookmarkId);
    set({
      savedCapPlanScenarios: next,
      toast: {
        message: '🗑️ 저장된 캡 시나리오 북마크를 삭제했습니다.',
        tone: 'info',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  // ================= PHASE 37-C: D-Day 48시간 워룸 세이브 영속화 & 2월 D-2 자동 경보 =================
  initDeadlineCountdown: (opts) => {
    const state = get();
    if (!state.userTeamId) return;
    if (
      !opts?.forceRestart &&
      state.deadlineCountdown &&
      (state.deadlineCountdown.seasonStartYear ?? state.seasonStartYear) === state.seasonStartYear
    ) {
      return;
    }
    const fresh = createInitialDeadlineCountdownState({
      teams: state.teams,
      userTeamId: state.userTeamId,
      tradeBlockIds: state.userTradeBlockIds,
      currentDate: state.currentDate,
      cba: state.cba,
      seasonStartYear: state.seasonStartYear,
      autoTriggeredAtD2: Boolean(opts?.autoTriggered),
      initialHoursRemaining: 48,
    });
    set({
      deadlineCountdown: fresh,
      ...(opts?.forceRestart
        ? {
            toast: {
              message: '🔄 D-Day 48시간 워룸을 초기화하고 세이브에 동기화했습니다.',
              tone: 'info' as const,
            },
          }
        : {}),
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  stepDeadlineCountdown: (hoursStep) => {
    const state = get();
    if (!state.userTeamId) return;
    const base =
      state.deadlineCountdown ??
      createInitialDeadlineCountdownState({
        teams: state.teams,
        userTeamId: state.userTeamId,
        tradeBlockIds: state.userTradeBlockIds,
        currentDate: state.currentDate,
        cba: state.cba,
        seasonStartYear: state.seasonStartYear,
      });
    const next = advanceDeadlineCountdown({
      state: base,
      hoursStep,
      teams: state.teams,
      userTeamId: state.userTeamId,
      cba: state.cba,
      currentDate: state.currentDate,
    });
    set({
      deadlineCountdown: next,
      toast: {
        message:
          next.hoursRemaining === 0
            ? '🔔 NBA 트레이드 데드라인 48시간 워룸이 마감되었습니다! (자동 저장 완료)'
            : `⏱️ 데드라인 워룸 +${hoursStep}시간 진행 (잔여 ${next.hoursRemaining}H · 시장 과열도 ${next.marketTemperature}° · 자동 저장)`,
        tone: next.hoursRemaining <= 6 ? 'info' : 'success',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  openTradeDeadlineWarRoom: () => {
    const state = get();
    if (!state.deadlineCountdown && state.userTeamId) {
      get().initDeadlineCountdown();
    }
    set({
      tradeInitialSubTab: 'deadline_live',
      activeTab: 'trade',
    });
  },

  clearTradeInitialSubTab: () => {
    set({ tradeInitialSubTab: null });
  },

  // ================= PHASE 38-A: 리그 루머 보드 · 에이전트 백채널 · 탬퍼링 리스크 =================
  refreshRumorBackchannelBoard: () => {
    const state = get();
    const fresh = createInitialRumorBackchannelState({
      teams: state.teams,
      userTeamId: state.userTeamId,
      currentDate: state.currentDate,
      agentNetwork: state.agentNetwork,
    });
    const prev = state.rumorBackchannel;
    set({
      rumorBackchannel: prev
        ? {
            ...prev,
            rumors: fresh.rumors.map((r) => {
              const boost = prev.activeBackchannelTargets[r.targetPlayerId];
              return boost
                ? { ...r, verifiedByBackchannel: true, intelBonusPct: boost.bonusPct }
                : r;
            }),
            lastRefreshDate: state.currentDate,
          }
        : fresh,
      toast: {
        message: '📡 최신 리그 인사이더 루머 피드를 갱신했습니다.',
        tone: 'info',
      },
    });
  },

  executeBackchannelContactAction: ({ agencyId, targetPlayerId, mode }) => {
    const state = get();
    if (!state.userTeamId) return;
    const res = executeBackchannelContact({
      state: state.rumorBackchannel,
      teams: state.teams,
      userTeamId: state.userTeamId,
      agencyId,
      targetPlayerId,
      mode,
      currentDate: state.currentDate,
      agentNetwork: state.agentNetwork,
      business: state.business,
    });

    const newLog: ActivityLog = {
      id: `log-bc-${Date.now()}`,
      date: state.currentDate,
      type: 'trade',
      message: res.logMessage,
    };

    set({
      rumorBackchannel: res.state,
      teams: res.updatedTeams,
      business: res.updatedBusiness,
      inbox: res.inboxMessage ? [res.inboxMessage, ...state.inbox].slice(0, 80) : state.inbox,
      logs: [newLog, ...state.logs].slice(0, 200),
      toast: { message: res.toastMessage, tone: res.toastTone },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  // ================= PHASE 38-B: 트레이닝 캠프 2K 스킬·뱃지 워크아웃 랩 & 멘토링 케미스트리 =================
  setSkillWorkoutSlotConfig: (slotIndex, playerId, trackId) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const base =
      state.trainingCampLab ?? createInitialTrainingCampLabState(userTeam, state.currentDate);
    const nextLab: TrainingCampLabState = {
      ...base,
      workoutSlots: base.workoutSlots.map((s) =>
        s.slotIndex === slotIndex
          ? {
              ...s,
              playerId,
              trackId,
              progressPct: s.playerId === playerId && s.trackId === trackId ? s.progressPct : 18,
              lastWorkoutDate: playerId ? state.currentDate : null,
            }
          : s
      ),
    };
    set({
      trainingCampLab: nextLab,
      toast: { message: `🏋️ 2K 집중 워크아웃 슬롯 #${slotIndex + 1} 설정을 저장했습니다.`, tone: 'info' },
    });
  },

  runSkillWorkoutDrill: (slotIndex) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const base =
      state.trainingCampLab ?? createInitialTrainingCampLabState(userTeam, state.currentDate);
    const res = runSkillWorkoutSession({
      state: base,
      team: userTeam,
      slotIndex,
      currentDate: state.currentDate,
      trainingFacilityLevel: state.business?.trainingFacilityLevel ?? 2,
    });
    const nextTeams = state.teams.map((t) => (t.id === userTeam.id ? res.team : t));
    const logEntry: ActivityLog = {
      id: `log-camp-skill-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: res.message,
    };
    set({
      teams: nextTeams,
      trainingCampLab: res.state,
      logs: [logEntry, ...state.logs].slice(0, 200),
      toast: { message: res.message, tone: res.breakthrough ? 'success' : 'info' },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  setMentorPairingConfig: (slotIndex, mentorId, menteeId) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const base =
      state.trainingCampLab ?? createInitialTrainingCampLabState(userTeam, state.currentDate);
    const mentor = mentorId ? userTeam.players.find((p) => p.id === mentorId) ?? null : null;
    const mentee = menteeId ? userTeam.players.find((p) => p.id === menteeId) ?? null : null;
    const nextBadge = mentor && mentee ? pickBestInheritedBadge(mentor, mentee) : null;
    const synergy =
      mentor && mentee ? Math.min(20, 11 + Math.max(0, Math.round((mentor.ovr - 78) * 0.5))) : 12;

    const nextLab: TrainingCampLabState = {
      ...base,
      mentorPairings: base.mentorPairings.map((p) =>
        p.slotIndex === slotIndex
          ? {
              ...p,
              mentorId,
              menteeId: menteeId === mentorId ? null : menteeId,
              inheritedBadgeId: nextBadge,
              synergyBonusPct: synergy,
              inheritanceProgressPct:
                p.mentorId === mentorId && p.menteeId === menteeId ? p.inheritanceProgressPct : 20,
            }
          : p
      ),
    };
    const nextTeams = state.teams.map((t) =>
      t.id === userTeam.id
        ? { ...t, campChemistryNetRtgBonus: computeStartingLineupChemistry(t, nextLab).netRtgBonus }
        : t
    );
    set({
      teams: nextTeams,
      trainingCampLab: nextLab,
      toast: { message: `🤝 베테랑-루키 1:1 멘토링 슬롯 #${slotIndex + 1}을 업데이트했습니다.`, tone: 'info' },
    });
  },

  runMentorPairingDrill: (slotIndex) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const base =
      state.trainingCampLab ?? createInitialTrainingCampLabState(userTeam, state.currentDate);
    const res = runMentoringSession({
      state: base,
      team: userTeam,
      slotIndex,
      currentDate: state.currentDate,
    });
    const nextTeams = state.teams.map((t) => (t.id === userTeam.id ? res.team : t));
    const logEntry: ActivityLog = {
      id: `log-camp-mentor-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: res.message,
    };
    set({
      teams: nextTeams,
      trainingCampLab: res.state,
      logs: [logEntry, ...state.logs].slice(0, 200),
      toast: { message: res.message, tone: res.inherited ? 'success' : 'info' },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  // ================= PHASE 39-A: NBA 구단주 이사회 (Board of Governors) 규정 개정 투표 =================
  voteBogProposal: (proposalId, vote) => {
    const state = get();
    const base =
      state.boardOfGovernors ??
      createInitialBogState({
        teams: state.teams,
        userTeamId: state.userTeamId,
        season: state.season,
        seasonStartYear: state.seasonStartYear,
        cba: state.cba,
      });
    const next = castUserBogVote(base, proposalId, vote);
    set({
      boardOfGovernors: next,
      toast: {
        message: `🗳️ 구단주 이사회 안건에 ${vote === 'yes' ? '찬성(YES)' : '반대(NO)'} 표결을 행사했습니다.`,
        tone: 'info',
      },
    });
  },

  lobbyBogTeamOwner: (proposalId, targetTeamId, desiredVote) => {
    const state = get();
    const base =
      state.boardOfGovernors ??
      createInitialBogState({
        teams: state.teams,
        userTeamId: state.userTeamId,
        season: state.season,
        seasonStartYear: state.seasonStartYear,
        cba: state.cba,
      });
    const res = lobbyTeamOwnerOnProposal({
      state: base,
      proposalId,
      targetTeamId,
      desiredVote,
      gmTrust: state.frontOffice?.gmTrust ?? 65,
    });
    set({
      boardOfGovernors: res.state,
      toast: {
        message: res.message,
        tone: res.flipped ? 'success' : 'info',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  finalizeBogProposal: (proposalId) => {
    const state = get();
    const base =
      state.boardOfGovernors ??
      createInitialBogState({
        teams: state.teams,
        userTeamId: state.userTeamId,
        season: state.season,
        seasonStartYear: state.seasonStartYear,
        cba: state.cba,
      });
    const res = finalizeBogProposalVote({
      state: base,
      proposalId,
      cba: state.cba,
      leagueSettings: state.leagueSettings,
      currentDate: state.currentDate,
    });
    const newLog: ActivityLog = {
      id: `log-bog-${proposalId}-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: res.logMessage,
    };
    set({
      boardOfGovernors: res.state,
      cba: res.updatedCba,
      leagueSettings: res.updatedSettings,
      inbox: [res.inboxMessage, ...state.inbox].slice(0, 80),
      logs: [newLog, ...state.logs].slice(0, 200),
      toast: {
        message: res.logMessage,
        tone: res.passed ? 'success' : 'info',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  conveneNewBogSummit: () => {
    const state = get();
    const next = createInitialBogState({
      teams: state.teams,
      userTeamId: state.userTeamId,
      season: state.season,
      seasonStartYear: (state.boardOfGovernors?.lastSummitSeasonYear ?? state.seasonStartYear) + 1,
      cba: state.cba,
      prev: state.boardOfGovernors,
      sessionTitle: `${state.season} NBA 차기 규정 특별 이사회`,
    });
    set({
      boardOfGovernors: next,
      toast: {
        message: '🏛️ 신규 NBA 구단주 이사회 총회가 소집되어 3건의 개정 안건이 상정되었습니다!',
        tone: 'info',
      },
    });
  },

  // ================= PHASE 39-B: NBA 사무국 랜덤 이벤트 · 규정 추가/삭제 투표 =================
  voteOfficeEvent: (eventId, vote) => {
    const state = get();
    const base =
      state.boardOfGovernors ??
      createInitialBogState({
        teams: state.teams,
        userTeamId: state.userTeamId,
        season: state.season,
        seasonStartYear: state.seasonStartYear,
        cba: state.cba,
        currentDate: state.currentDate,
      });
    const next = castUserOfficeEventVote(base, eventId, vote);
    set({
      boardOfGovernors: next,
      toast: {
        message: `🗳️ 사무국 긴급 안건에 ${vote === 'yes' ? '찬성(YES)' : '반대(NO)'} 표결을 행사했습니다.`,
        tone: 'info',
      },
    });
  },

  lobbyOfficeEventOwner: (eventId, targetTeamId, desiredVote) => {
    const state = get();
    const base =
      state.boardOfGovernors ??
      createInitialBogState({
        teams: state.teams,
        userTeamId: state.userTeamId,
        season: state.season,
        seasonStartYear: state.seasonStartYear,
        cba: state.cba,
        currentDate: state.currentDate,
      });
    const res = lobbyTeamOwnerOnOfficeEvent({
      state: base,
      eventId,
      targetTeamId,
      desiredVote,
      gmTrust: state.frontOffice?.gmTrust ?? 65,
    });
    set({
      boardOfGovernors: res.state,
      toast: {
        message: res.message,
        tone: res.flipped ? 'success' : 'info',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  finalizeOfficeEvent: (eventId) => {
    const state = get();
    const base =
      state.boardOfGovernors ??
      createInitialBogState({
        teams: state.teams,
        userTeamId: state.userTeamId,
        season: state.season,
        seasonStartYear: state.seasonStartYear,
        cba: state.cba,
        currentDate: state.currentDate,
      });
    const res = finalizeOfficeEventVote({
      state: base,
      eventId,
      teams: state.teams,
      userTeamId: state.userTeamId,
      business: state.business,
      frontOffice: state.frontOffice,
      rumorBackchannel: state.rumorBackchannel,
      currentDate: state.currentDate,
    });
    const newLog: ActivityLog = {
      id: `log-office-ev-${eventId}-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: res.logMessage,
    };
    set({
      boardOfGovernors: res.state,
      teams: res.teams,
      business: res.business,
      frontOffice: res.frontOffice,
      rumorBackchannel: res.rumorBackchannel,
      inbox: [res.inboxMessage, ...state.inbox].slice(0, 80),
      logs: [newLog, ...state.logs].slice(0, 200),
      toast: {
        message: res.logMessage,
        tone: res.passed ? 'success' : 'info',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  addOfficeEventVote: (eventId) => {
    const state = get();
    const base =
      state.boardOfGovernors ??
      createInitialBogState({
        teams: state.teams,
        userTeamId: state.userTeamId,
        season: state.season,
        seasonStartYear: state.seasonStartYear,
        cba: state.cba,
        currentDate: state.currentDate,
      });
    const res = addOfficeEventToState({
      state: base,
      eventId,
      teams: state.teams,
      userTeamId: state.userTeamId,
      season: state.season,
      seasonStartYear: state.seasonStartYear,
      currentDate: state.currentDate,
      cba: state.cba,
      tamperingRiskScore: state.rumorBackchannel?.tamperingRiskScore ?? 0,
      isRandomTriggered: !eventId,
    });
    set({
      boardOfGovernors: res.state,
      toast: {
        message: res.message,
        tone: res.addedEvent ? 'success' : 'info',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  deleteOfficeEventVote: (eventId) => {
    const state = get();
    if (!state.boardOfGovernors) return;
    const res = removeOfficeEventVote(state.boardOfGovernors, eventId);
    set({
      boardOfGovernors: res.state,
      toast: {
        message: res.message,
        tone: res.removedTitle ? 'info' : 'error',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  updateOfficeEventSettings: (patch) => {
    const state = get();
    const base =
      state.boardOfGovernors ??
      createInitialBogState({
        teams: state.teams,
        userTeamId: state.userTeamId,
        season: state.season,
        seasonStartYear: state.seasonStartYear,
        cba: state.cba,
        currentDate: state.currentDate,
      });
    const next = updateOfficeEventRandomSettings(base, patch);
    const s = next.officeEventSettings!;
    const freqLabel =
      s.randomFrequency === 'chaos' ? '카오스' : s.randomFrequency === 'low' ? '낮음' : '표준';
    set({
      boardOfGovernors: next,
      toast: {
        message: `⚙️ 사무국 랜덤 설정 저장 · 랜덤 발동 ${s.randomEventsEnabled ? 'ON' : 'OFF'} · 빈도 ${freqLabel} · 표결 변심 ${s.voteVolatilityEnabled ? 'ON' : 'OFF'}`,
        tone: 'info',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  openBogOfficeEventCenter: () => {
    set({
      activeTab: 'office',
      frontOfficeInitialSubTab: 'bog_events',
    });
  },

  clearFrontOfficeInitialSubTab: () => {
    set({ frontOfficeInitialSubTab: null });
  },

  // ================= PHASE 40-D: 파이널 우승 반지 수여식 · 영구결번 세리머니 & 다이너스티 명예의 전당 =================
  openRingCeremony: (ringId) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const rings = (state.leagueRecords?.championshipRings ?? []).filter((r) => r.teamId === userTeam.id);
    let targetRing = ringId ? rings.find((r) => r.id === ringId) : rings[0];

    if (!targetRing) {
      const existingUserRings = state.seasonHistory.filter((h) => h.championId === userTeam.id).length;
      const star = [...userTeam.players].sort((a, b) => b.ovr - a.ovr)[0];
      targetRing = createChampionshipRingArtifact({
        team: userTeam,
        season: state.season,
        runnerUpName: 'NBA 역대 왕조 기념전',
        seriesScore: '4-2',
        finalsMvpName: star?.name ?? `${userTeam.abbr} Franchise Star`,
        finalsMvpStats: `프랜차이즈 에이스 · OVR ${star?.ovr ?? 88}`,
        existingUserRings,
        isCommemorativePreview: existingUserRings === 0,
      });
    }

    set({
      activeCeremony: buildRingNightCeremony({
        ring: targetRing,
        team: userTeam,
        currentDate: state.currentDate,
      }),
    });
  },

  openJerseyCeremony: (jerseyId) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const jersey = (state.leagueRecords?.retiredJerseys ?? []).find((j) => j.id === jerseyId);
    if (!jersey) return;
    const jerseyTeam = state.teams.find((t) => t.id === jersey.teamId) ?? userTeam;
    set({
      activeCeremony: buildJerseyRetirementCeremony({
        jersey,
        team: jerseyTeam,
        currentDate: state.currentDate,
      }),
    });
  },

  openHofCeremony: (inducteePlayerId) => {
    const state = get();
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    if (!userTeam) return;
    const found = inducteePlayerId
      ? state.hallOfFame.find((h) => h.playerId === inducteePlayerId)
      : state.hallOfFame.find((h) => h.primaryTeamId === userTeam.id) ?? state.hallOfFame[0];

    const inductee =
      found ??
      buildSyntheticHofShowcase({
        team: userTeam,
        season: state.season,
        careerStats: state.careerStats,
      });
    const inducteeTeam = state.teams.find((t) => t.id === inductee.primaryTeamId) ?? userTeam;
    set({
      activeCeremony: buildHofInductionCeremony({
        inductee,
        team: inducteeTeam,
        currentDate: state.currentDate,
      }),
    });
  },

  completeActiveCeremony: (speechStyle) => {
    const state = get();
    if (!state.activeCeremony) return '';
    const baseRecords = state.leagueRecords ?? createInitialLeagueRecordsState();
    const res = completeDynastyCeremony({
      ceremony: state.activeCeremony,
      speechStyle,
      teams: state.teams,
      userTeamId: state.userTeamId,
      business: state.business,
      frontOffice: state.frontOffice,
      leagueRecords: baseRecords,
      currentDate: state.currentDate,
    });
    const newLog: ActivityLog = {
      id: `log-ceremony-${Date.now()}`,
      date: state.currentDate,
      type: 'system',
      message: res.logMessage,
    };
    set({
      teams: res.teams,
      business: res.business,
      frontOffice: res.frontOffice,
      leagueRecords: res.leagueRecords,
      inbox: [res.inboxMessage, ...state.inbox].slice(0, 80),
      logs: [newLog, ...state.logs].slice(0, 200),
      toast: {
        message: res.logMessage,
        tone: 'success',
      },
    });
    void get().saveToSlot(0, '자동 저장 (AUTO)');
    return res.rewardSummary;
  },

  closeActiveCeremony: () => {
    set({ activeCeremony: null });
  },
}));




