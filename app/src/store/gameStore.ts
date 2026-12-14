import { medicalRecord, openingHealth } from '../engine/injurySites';
import type { StartScene } from '../engine/scenario';
import {finishAll, liveScores, seasonClock} from './seasonClock';
import {restoreAssignments} from '../engine/affiliateRecord';
import {affiliateDay, setRecallPlan} from '../engine/affiliate';
import {validInstructions} from '../engine/rotationMinutes';
import {arrangeOpening} from '../engine/openingRoster';
import {convertTwoWay,manageTwoWays,trackTwoWays,fillTwoWay} from '../engine/twoWaySeason';
import {cloneInitialTeams} from '../engine/openingReview';
import {signedService} from '../engine/contractRecord';
import {seasonReport} from '../engine/seasonReport';
import {clubAction,relationshipGame,applyOwnerFeedback,movedPlayer,recordBond,GM,playerKey,coachId,staffKey,ownerId,reconcilePacts,type ClubMove} from '../engine/clubRelations';
import {apronPay,book,bookRelease,convertMle,payroll,type BudgetPlan} from '../engine/financeBook';
import { pendingPros } from '../engine/prospectJourney';
import {closeFinance,fiscalTrust,ownerLine} from '../engine/fiscal';
import {negotiateExtension,type ExtensionOffer} from '../engine/extension';
import {closeLedger,seedLedger} from '../engine/pickLedger';
import {runSummer,type SummerCommand} from '../engine/summerFlow';
import {newSummer,openSummerGame,type SummerLeagueState} from '../engine/summer';
import {closeCamp,slots} from '../engine/summerDeals';
import {pendingPicks} from '../engine/summerApron';
import {advanceRights,bringOver,canJoin,releaseExpiredRights} from '../engine/draftStash';
import { createEmployment,publicFront,stepStaff,activeGM,type Employment,type PersonalProfile } from '../engine/personnel';
import {attachSigners,recoverSigners} from '../engine/tradeTenure';
import { dismissalDue,jobAction,inactive,updateEmployment,employmentNews,type CareerMove } from '../engine/employment';
import { runPicks, makeDraftSpace, releasedPlayer, type DraftAction } from '../engine/draftNight';
import { orderByPublicRank, reviewClasses } from '../engine/draftSelection';
import { nextScoutDate, planScoutingTrip, draftDay } from '../engine/scoutingEngine';
import { restoreDraft } from '../engine/draftSave';
import { startOpeningClass } from '../engine/draftClass';
import { answerInterview } from '../engine/draftIntel';
import type { WorkoutFocus, InterviewTopic } from '../types/game';
import { canSign, negotiate } from '../engine/negotiation';
import { reconcileOffers, sourceOffer } from '../engine/tradeInbox';
import { remember } from '../engine/gmRelations';
import { detailFor, preparePlayer } from '../engine/playerGrowth';
import { create } from 'zustand';
import {changeDesk,publishWire,openedWire,agentPitch,receiveCounter,receiveSignTradeReply} from '../engine/newsWire';
import {emptyWire,nextWireAlert,type NewsWire,type DeskAction} from '../engine/wireModel';
import type {CompletedFaSigning} from '../types/game';
import { startWorld, nextWorldClass, eligibleClass, toggleWatch } from '../engine/prospectWorld';
import rawLeagueData from '../data/leagueData.json';
import {
  advanceAllStarWeekendProgress,
  buildAllStarRecapInbox,
  buildAllStarWeekendState,
  simulateAllStarGame,
  simulateDunkContest,
  simulateThreePointContest,
} from '../engine/allStarEngine';
import {
  generateIncomingOffersForUser,
  maybeGeneratePeriodicIncomingOffer,
  simulateAiTradesForWindow,
} from '../engine/aiTradeEngine';
import {
  buildAwardsInboxMessage,
  computeLeagueStatLeaders,
  computeSeasonAwards,
  inductRetiredToHallOfFame,
  mergeSeasonIntoCareerStats,
} from '../engine/awardsEngine';
import {
  applyDraftNightTrade,
  evaluateDraftNightTradeAI,
  generateAiTradeDownOffers,
  validateDraftNightTrade,
} from '../engine/draftTradeEngine';
import {
  advanceFreeAgencyDay,
  applySignAndTrade,
  computeContractTotalValue,computeTeamCapSheet,outstandingQo,settleCampExceptions,
  createEmptyExceptionUsage,
  createInitialFreeAgencyState,
  evaluateFaOfferInterest,
  evaluateSignAndTradeAI,
  finalizeFaSigningOnState, reservedIssue,
  getExceptionCeilingForFa,
  getExceptionLabel,
  renouncePlayerBirdRights,
  toggleRfaQualifyingOffer,
  validateSignAndTrade,
} from '../engine/freeAgencyEngine';
import { matchPreview, validateDirectOffer } from '../engine/directNegotiation';
import { canAdvanceMarket, incomingSheet, isOutsideRfa, rfaClock, type ReceiptPeriod } from '../engine/rfaRules';
import {
  createInitialFrontOfficeState,
  ensureTeamStaff,
  evaluateFrontOfficeProgress,
  nextOwnerReview,
  playedInRound,
  hireAssistantStaffFromMarket,
} from '../engine/frontOfficeEngine';
import {
  createInitialOnboardingInbox,
  createMilestoneMessages,
  getRecommendedTacticsForCoach,
  narrativeEventToInboxMessage,
} from '../engine/inboxEngine';
import { simulateMatch } from '../engine/matchEngine';
import {
  autoSubstituteLineup,
  callLiveTimeout,
  createLiveMatchSession,
  liveMatchToGameResult,
  simLiveToEnd,
  simLiveToQuarterEnd,
  stepLivePossession,
  substituteLivePlayer,
  updateLiveUserCoaching,
} from '../engine/liveMatchEngine';
import {
  applyPostGameFatigueAndMedical,
  applyRehabProtocolToPlayer,
  getLoadManagementLabel,
  getRecommendedLoadManagementIds,
  isBackToBackDate,
} from '../engine/medicalEngine';
import {
  advanceDevelopmentProgress,
  assignPlayerToGLeague,
  assignTrainingSlot,
  clearTrainingSlot,
  createInitialDevelopmentState,
  recallPlayerFromGLeague,
} from '../engine/analyticsDevEngine';
import {
  advanceDeadlineMarket,
  finishWaiverWindow,
  buildDeadlineRumors,
  canClaimWaiverPlayer,
  createInitialDeadlineMarketState,
  createWaiverEntry,
  negotiateUserPlayerBuyout,
  signBuyoutMarketPlayer,
  toggleUserWaiverClaimOnMarket,
} from '../engine/deadlineMarketEngine';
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
} from '../engine/narrativeEngine';
import {
  fillUnderstaffedAiRosters,
  generateFutureDraftClass,
  runDraftLottery,
} from '../engine/offseasonEngine';
import {
  advanceNbaCupProgress,
  createInitialNbaCupState,
  reconstructNbaCupFromSchedule,
} from '../engine/nbaCupEngine';
import { dueGame, roundEnd, playoffMatch, throughPlayoffDay } from '../engine/playoffCalendar';
import { advancePlayoffRound, initializePlayoffs, postseasonSeed, sortConferenceStandings } from '../engine/playoffs';
import { generateSeasonSchedule, generateSeasonScheduleBundle, getSeasonCalendarMeta } from '../engine/schedule';
import {
  advanceScoutingByDate,
  assignScoutToProspect,
  cancelScoutAssignment,
  createInitialScoutingState,
  inviteProspectToPrivateWorkout,
} from '../engine/scoutingEngine';
import { applyMultiTeamTrade, getTradeDeadlineDate, validateMultiTeamTradeCBA } from '../engine/tradeEngine';
import type {
  ActivityLog,
  AllStarWeekendState,
  CBAConfig,
  ContractOptionType,
  DeadlineMarketState,
  DevelopmentState,
  DraftContractType,
  DraftNightTradeProposal,
  DraftProspect,
  FaContractOffer,
  FaExceptionType,
  FreeAgencyState,
  FreeAgent,
  FrontOfficeState,
  GameResult,
  HallOfFameInductee,
  InboxMessage,
  IncomingTradeOffer,
  InjuryRehabProtocol,
  LeagueDataFile,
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
  PlayoffState,
  SaveSlotMeta,
  ScheduledGame,
  ScoutingState,
  SeasonAwards,
  SeasonHistoryRecord,
  SignAndTradeProposal,
  Team,
  TeamTactics,
  TrainingFocus,
} from '../types/game';
import { addDaysIso, computeTeamOvr, formatMillions, formatMoney } from '../utils/format';
import { deleteSnapshot, listSaveMetas, loadSnapshot, saveSnapshot } from './saveLoad';
import { parseBackup, replaceSlot } from './saveFile';

const initialData = rawLeagueData as unknown as LeagueDataFile;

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

export interface GameStore {
  wire: NewsWire;
  jobs: Employment|null;
  careerMove: (action:CareerMove)=>Promise<boolean>;
  careerNext: (days?:number)=>Promise<void>;
  selectedNews:string|null;
  newsArrival?:string;
  actOnNews:(action:DeskAction)=>Promise<void>;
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
  scouting: ScoutingState | null;
  currentAwards: SeasonAwards | null;
  seasonHistory: SeasonHistoryRecord[];
  careerStats: Record<string, PlayerCareerStats>;
  hallOfFame: HallOfFameInductee[];
  frontOffice: FrontOfficeState | null;
  lockerRoom: LockerRoomState | null;
  development: DevelopmentState | null;
  deadlineMarket: DeadlineMarketState | null;
  logs: ActivityLog[];
  activeTab: ActiveTab;
  selectedPlayerId: string | null;
  profilePlayerId: string | null;
  activeBoxScore: GameResult | null;
  liveMatch: LiveMatchState | null;
  saveMetas: SaveSlotMeta[];
  toast: { message: string; tone: 'info' | 'success' | 'error' } | null;

  refreshSaveMetas: () => Promise<void>;
  selectTeam: (teamId: string, generateFirstClass?: boolean, openingId?:string,profile?:PersonalProfile,camp?:boolean) => Promise<void>;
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
  watchProspect: (id:string) => Promise<void>;
  assignScout: (scoutId: string, prospectId: string) => Promise<void>;
  dispatchItinerary: (scoutId:string,ids:string[]) => Promise<void>;
  cancelScout: (scoutId: string) => Promise<void>;
  inviteToPrivateWorkout: (prospectId: string, focus?:WorkoutFocus,topic?:InterviewTopic) => Promise<void>;
  interviewFollowUp: (id:string,topic:InterviewTopic) => Promise<void>;
  advanceScoutEvent: () => Promise<void>;
  advanceDraft: (action:DraftAction) => Promise<void>;
  toggleBigBoardProspect: (prospectId: string) => Promise<void>;
  moveBigBoardProspect: (prospectId: string, direction: 'up' | 'down') => Promise<void>;

  signFreeAgent: (faId: string, salary: number, contractLabel: string, isTwoWay: boolean) => Promise<void>;
  waivePlayer: (playerId: string,stretch?:boolean) => Promise<void>;
  changeBudget:(plan:BudgetPlan)=>Promise<void>;
  clubMove:(move:ClubMove)=>Promise<boolean>;
  extendContract:(id:string,offer:ExtensionOffer,sign:boolean)=>Promise<void>;
  proposeTrade: (proposal: MultiTeamTradeProposal) => Promise<void>;
  executeMultiTeamTrade: (proposal: MultiTeamTradeProposal) => Promise<boolean>;
  setMinutePlan: (instructions:Record<string,number>)=>Promise<void>;
  updateTactics: (tactics: TeamTactics) => Promise<void>;
  toggleStarter: (playerId: string) => Promise<void>;
  setPlayerLoadManagement: (playerId: string, plan: LoadManagementPlan) => Promise<void>;
  setPlayerRehabProtocol: (playerId: string, protocol: InjuryRehabProtocol) => Promise<void>;
  applyRecommendedLoadManagement: () => Promise<void>;
  hireHeadCoach: (candidateId: string) => Promise<void>;
  hireStaffMember: (candidateId: string) => Promise<void>;
  resolveNarrativeChoice: (choice: NarrativeChoice) => Promise<void>;

  advanceDays: (days: number) => Promise<void>;
  simNextUserGame: () => Promise<void>;
  simToRegularSeasonEnd: () => Promise<void>;
  simPlayoffRound: () => Promise<void>;

  // Phase 7A: Live Play-by-Play & Timeout Coaching
  startLiveNextGame: () => Promise<void>;
  startLivePlayoffGame: (seriesId: string) => Promise<void>;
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
    deny?: string | null;
    autoFoul?: boolean;
    autoRotate?: boolean;
  }) => void;
  resumeLiveMatch: () => void;
  commitLiveMatchResult: () => Promise<void>;
  abortLiveMatch: () => void;

  startDraftLottery: () => Promise<void>;
  draftProspectForUser: (
    prospectId: string,
    contractType?: DraftContractType,
    waivePlayerIds?: string|string[]
  ) => Promise<void>;
  signDraftRight: (id:string, waiveIds:string[])=>Promise<void>;
  simToNextUserDraftPick: () => Promise<void>;
  simCurrentRound: () => Promise<void>;
  simRestOfDraft: () => Promise<void>;
  executeDraftNightTrade: (proposal: DraftNightTradeProposal) => Promise<boolean>;
  acceptDraftTradeDownOffer: (offerId: string) => Promise<void>;
  summerAction:(cmd:SummerCommand|{type:'live'})=>Promise<void>;
  lastSummer:SummerLeagueState|null;

  // Phase 6A: July Offseason Free Agency, RFA Matching, S&T & Cap Holds
  enterFreeAgencyPhase: () => Promise<void>;
  advanceFaDays: (days: number) => Promise<void>;
  advanceFaToMoratoriumLift: () => Promise<void>;
  submitFaOffer: (input: {
    faId: string;
    received?: ReceiptPeriod;
    years: number;
    firstYearSalary: number;
    option: ContractOptionType;
    hasNtc: boolean;
    exceptionUsed: FaExceptionType;
  }) => Promise<boolean>;
  submitSignAndTrade: (proposal: SignAndTradeProposal) => Promise<boolean>;
  renounceCapHold: (faId: string) => Promise<void>;
  toggleOwnRfaQo: (faId: string) => Promise<void>;
  decideRfaMatch: (offerId: string, match: boolean) => Promise<void>;
  finishFreeAgencyAndStartSeason: (delegate?:boolean) => Promise<void>;
  startNextSeason: () => Promise<void>;

  saveToSlot: (slotId: number, saveName?: string) => Promise<void>;
  openingPanel?: StartScene['panel'];
  loadFromSlot: (slotId: number | StartScene) => Promise<void>;
  deleteSlot: (slotId: number) => Promise<void>;
  exportCurrentSave: () => string | null;
  importSaveJson: (jsonText: string, slotId: number) => Promise<void>;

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
  recruitTwoWay:(id:string)=>Promise<void>;
  promoteTwoWay:(id:string,years:1|2)=>Promise<void>;
  sendPlayerToGLeague: (playerId: string) => Promise<void>;
  recallFromGLeague: (playerId: string) => Promise<void>;
  planRecall: (club: string, id: string, index: number, seen: number, wait: number) => Promise<void>;
  setTrainingSlot: (slotIndex: 0 | 1 | 2, playerId: string, focus: TrainingFocus) => Promise<void>;
  clearTrainingAssignment: (slotIndex: 0 | 1 | 2) => Promise<void>;

  // Phase 9A: Trade Deadline War Room, 48h Waiver Wire & Buyout Market Actions
  requestWarRoomOffers: () => Promise<void>;
  toggleWaiverClaim: (entryId: string) => Promise<void>;
  negotiatePlayerBuyout: (playerId: string) => Promise<void>;
  signBuyoutPlayer: (candidateId: string) => Promise<void>;
  simToTradeDeadline: (target: 'warroom' | 'buyout') => Promise<void>;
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
    userTeamName: inactive(state)&&state.jobs ? activeGM(state.jobs).name+' · '+(activeGM(state.jobs).retired?'은퇴':'자유 신분') : team.name,
    teamRecord: `${team.wins}승 ${team.losses}패`,
    payroll: team.payroll,
    version: '2.3.0',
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
      summerLive:state.liveMatch?.mode==='summer'?state.liveMatch:undefined,
      lastSummer:state.lastSummer,
      freeAgency: state.freeAgency,
      inbox: state.inbox.slice(0, 80),
      prepReviewed: state.prepReviewed,
      leagueTrades: state.leagueTrades.slice(0, 120),
      wire:state.wire,
      jobs:state.jobs??undefined,
      userTradeBlockIds: state.userTradeBlockIds,
      scouting: state.scouting,
      upcomingDraftClass: state.upcomingDraftClass,
      cba: state.cba,
      currentAwards: state.currentAwards,
      seasonHistory: state.seasonHistory,
      careerStats: state.careerStats,
      hallOfFame: state.hallOfFame,
      frontOffice: state.frontOffice,
      lockerRoom: state.lockerRoom,
      development: state.development,
      deadlineMarket: state.deadlineMarket,
    },
  };
}

function accumulateBox(statsMap: Record<string, PlayerSeasonStats>, box: PlayerBoxLine[], team: Team, date:string) {
  const teamId = team.id;
  for (const line of box) {
    if(!line.min&&!(line.seconds??0))continue;
    const existing = statsMap[line.playerId];
    const seconds=line.seconds??line.min*60;
    if (!existing) {
      const rookie = team.players.find(p => p.id === line.playerId)?.rookieMeta;
      statsMap[line.playerId] = {
        prospectId: rookie?.prospectId,
        draftYear: rookie?.draftYear,
        playerId: line.playerId,
        name: line.name,
        teamId,
        pos: line.pos,
        gp: 1,
        stints:[{teamId,first:date,last:date,gp:1,min:line.min,pts:line.pts}],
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
        starts:Number(!!line.started),twentyMinutes:Number(seconds>=1200),fifteenMinutes:Number(seconds>=900&&seconds<1200),
        tov:line.tov??0,
        ftm: line.ftm,
        fta: line.fta,
      };
    } else {
      existing.gp += 1;
      // 이전 저장 파일에 상세 이력이 없으면 새 수치로 과거 구단을 추정하지 않는다.
      if(existing.stints){
        const recent=existing.stints.at(-1);
        if(recent?.teamId===teamId){
          recent.last=date;
          recent.gp++; recent.min+=line.min; recent.pts+=line.pts;
        }else existing.stints.push({teamId,first:date,last:date,gp:1,min:line.min,pts:line.pts});
      }
      if(existing.starts!==undefined&&line.started)existing.starts++;
      if(existing.twentyMinutes!==undefined&&seconds>=1200)existing.twentyMinutes++;
      if(existing.fifteenMinutes!==undefined&&seconds>=900&&seconds<1200)existing.fifteenMinutes++;
      if(existing.tov!==undefined)existing.tov+=line.tov??0;
      existing.teamId=teamId;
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

function runSimulationUntil(state:GameStore,targetDate:string,overrideResults?:Map<string,GameResult>){
  return finishAll(calendarSteps(state,targetDate,overrideResults));
}

function* calendarSteps(
  state: GameStore,
  targetDate: string,
  overrideResults?: Map<string, GameResult>,
  report=false
) {
  const jobs=state.jobs?structuredClone(state.jobs):null;
  let nextTeams = structuredClone(state.teams);
  const teamMap = new Map(nextTeams.map((t) => [t.id, t]));
  let regularMarket=state.freeAgents.map(f=>f.affiliate?{...f}:f);
  let windows=state.deadlineMarket ? structuredClone(state.deadlineMarket) :
    createInitialDeadlineMarketState(nextTeams,state.userTeamId,state.season,state.currentDate,state.seasonStartYear);
  const nextSchedule = state.schedule.map((g) => ({ ...g }));
  const nextCup = state.nbaCup
    ? structuredClone(state.nbaCup)
    : reconstructNbaCupFromSchedule(state.season, nextTeams, nextSchedule, state.seasonStartYear);
  const nextShowcaseResults: Record<string, GameResult> = { ...state.showcaseResults };
  const nextStats: Record<string, PlayerSeasonStats> = structuredClone(state.playerStats);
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

  // 일괄 진행에서도 경기일에 해당하는 명단으로 뛴다. 트레이드는 해당 날짜 경기 후 집행한다.
  const settled:LeagueTradeRecord[]=[];
  const priorTrades=state.leagueTrades.filter(t=>t.season===state.season&&t.isAiGenerated).length;
  const deadline=getTradeDeadlineDate(state.seasonStartYear);
  let calendarCursor=state.currentDate, nextAllStar=state.allStar;
  const selection=(state.seasonStartYear+1)+'-02-05';
  const festivalEnd=getSeasonCalendarMeta(state.seasonStartYear).allStarEndDate;
  function closeDays(until:string) {
    while(calendarCursor<until){
      const day=addDaysIso(calendarCursor,1);
      affiliateDay(nextTeams,day,state.seasonStartYear,state.userTeamId,regularMarket,nextStats,(p,note)=>{
        const last=p.gLeagueStats?.recent?.[0];
        if (note === '예약 소집' || note === '예약 전 일정 종료') {
          const performance = last?.date === day ? ` 마지막 경기에서 ${last.min}분간 ${last.pts}점 ${last.reb}리바운드 ${last.ast}도움을 기록했습니다.` : '';
          const body = note === '예약 소집'
            ? `${p.name} 선수가 예약한 경기 수를 채우고 NBA 팀에 복귀했습니다.${performance}`
            : `${p.name} 선수가 예약한 출전 수를 채우기 전에 산하팀 일정이 끝나 NBA 팀으로 복귀했습니다.`;
          newInbox.unshift({id: 'planned-return-' + day + '-' + p.id, date:day, category:'coach',
            senderName:'선수 육성 코치', senderRole:'산하팀', subject:'[G리그 '+note+'] '+p.name,
            targetPlayerId:p.id,body, quickLinkTab:'dev',quickLinkLabel:'파견 이력',read:false,requiresAction:false});
          return;
        }
        const body=note==='복귀전 완료' && last?.date===day
          ? `${p.name} 선수가 산하팀에서 ${last.min}분간 ${last.pts}점 ${last.reb}리바운드 ${last.ast}도움을 기록하고 복귀했습니다. 24분 제한이 ${p.minuteCapGames}경기 남았습니다.`
          : `${p.name} 선수가 복귀전을 치르지 않고 1군으로 돌아왔습니다. 의료 상태와 휴식 계획을 확인하세요.`;
        newInbox.unshift({id:'rehab-return-'+day+'-'+p.id,date:day,category:'medical',
          senderName:'메디컬 디렉터',senderRole:'의료진',subject:'[G리그 '+note+'] '+p.name,
          targetPlayerId:p.id,body,quickLinkTab:'dev',quickLinkLabel:'파견 이력',read:false,requiresAction:false});
      });
      if(calendarCursor<deadline&&settled.length+priorTrades<15){
        const market=simulateAiTradesForWindow(nextTeams,state.userTeamId,state.cba,calendarCursor,day,state.season,
            state.seasonStartYear,priorTrades+settled.length);
        if(market.trades.length){
          nextTeams=market.teams;
          for(const t of nextTeams)teamMap.set(t.id,t);
          newLogs.unshift(...market.logs);
          newInbox.unshift(...market.inboxMessages);
          // 해당 날짜의 인사 평가가 끝나기 전에 거래 당사자를 기록한다.
          settled.unshift(...market.trades.map(tr=>jobs?attachSigners(jobs,tr):tr));
        }
      }
      const daily=advanceDeadlineMarket({
        market:windows,teams:nextTeams,freeAgents:regularMarket,userTeamId:state.userTeamId,cba:state.cba,
        prevDate:calendarCursor,currentDate:day,seasonStartYear:state.seasonStartYear,newInbox,newLogs,
      });
      windows=daily.market;
      nextTeams=daily.teams;
      regularMarket=daily.freeAgents;
      for(const t of nextTeams)teamMap.set(t.id,t);
      if((day>=selection&&(!nextAllStar||nextAllStar.stage==='preview'))||
          (day>festivalEnd&&nextAllStar?.stage!=='complete')){
        nextAllStar=advanceAllStarWeekendProgress({
          allStar:nextAllStar,teams:nextTeams,playerStats:nextStats,season:state.season,
          seasonStartYear:state.seasonStartYear,userTeamId:state.userTeamId,currentDate:day,newLogs,newInbox,
        });
      }
      if(jobs)stepStaff(jobs,nextTeams,day);
      calendarCursor=day;
    }
  }

  let nextFrontOffice = state.frontOffice;
  // Process games day-by-day so dynamically scheduled NBA Cup knockouts run seamlessly in chronological order
  while (true) {
    let nextDay: string | null = null;
    for (const g of nextSchedule) {
      if (!g.played && g.date <= targetDate) {
        if (!nextDay || g.date < nextDay) nextDay = g.date;
      }
    }
    if (!nextDay) break;

    closeDays(addDaysIso(nextDay,-1));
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
      g.possessions=res.possessions;
      g.overtimes=Math.max(0,res.homeQuarters.length-4);
      g.homeScore = res.homeScore;
      g.awayScore = res.awayScore;
      resultsByGameId.set(g.id, res);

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

        accumulateBox(nextStats, res.homeBox, home,g.date);
        accumulateBox(nextStats, res.awayBox, away,g.date);
        trackTwoWays(home,res.homeBox,state.seasonStartYear);
        trackTwoWays(away,res.awayBox,state.seasonStartYear);
        relationshipGame(home,g.date,res.homeBox,homeWon,state.cba,home.id===state.userTeamId,newInbox,newLogs);
        relationshipGame(away,g.date,res.awayBox,!homeWon,state.cba,away.id===state.userTeamId,newInbox,newLogs);
        applyPostGameFatigueAndMedical({
          team: home,
          boxScore: res.homeBox,
          gameDate: g.date,
          lastTeamGameDate: lastHomeDate,
          isUserTeam: home.id === state.userTeamId,
          newLogs,
          newInbox,
        });
        applyPostGameFatigueAndMedical({
          team: away,
          boxScore: res.awayBox,
          gameDate: g.date,
          lastTeamGameDate: lastAwayDate,
          away:true,
          isUserTeam: away.id === state.userTeamId,
          newLogs,
          newInbox,
        });
        for(const t of [home,away])if(t.id!==state.userTeamId)
          manageTwoWays(t,regularMarket,state.cba,state.seasonStartYear,g.date,nextStats,p=>{
            windows.waiverWire.unshift(createWaiverEntry(t,p,g.date,'waived'));
          });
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
    // 휴식과 일괄 진행의 길이가 인사 평가 횟수를 바꾸지 않도록 경기 종료일에 반영한다.
    const employer = teamMap.get(state.userTeamId ?? '');
    const appearance = employer && dayGames.find(g => g.played && !g.isPreseason &&
      (g.homeTeamId === employer.id || g.awayTeamId === employer.id));
    if (employer && appearance && nextFrontOffice) {
      const gp = employer.wins + employer.losses;
      if (appearance.eventType === 'nba_cup_final' ||
          (appearance.countsForStandings !== false && gp > 0 && nextOwnerReview(gp - 1) === gp)) {
        nextFrontOffice = evaluateFrontOfficeProgress({
          frontOffice: nextFrontOffice,
          post: jobs?.posts[employer.id],
          team: employer,
          allTeams: nextTeams,
          cba: state.cba,
          nbaCup: nextCup,
          playoffs: null,
          currentDate: nextDay,
          newInbox,
          newLogs,
        });
      }
      nextFrontOffice = applyOwnerFeedback(employer, nextFrontOffice);
      if (jobs && nextFrontOffice && dismissalDue(jobs, employer, nextFrontOffice.gmTrust)) {
        targetDate = nextDay;
        break;
      }
    }
    if(report && nextDay<targetDate && nextDay>state.currentDate){
      const recent = state.userTeamId && newResults.length ? newResults : dayGames.slice(-4).flatMap(g=>resultsByGameId.get(g.id)??[]);
      const finish: boolean=yield liveScores(nextDay,resultsByGameId.size,teamMap.get(state.userTeamId??''),recent,settled,{
        from:state.currentDate,club:state.userTeamId,wire:state.wire,jobs,logs:newLogs,
      });
      if(finish){targetDate=nextDay;break}
    }
  }

  closeDays(targetDate);
  const allRegPlayed = nextSchedule
    .filter((g) => !g.isPreseason && g.countsForStandings !== false)
    .every((g) => g.played);
  let nextPhase = state.gamePhase;
  let nextPlayoffs = state.playoffs;
  let playoffsJustStarted = false;

  if (allRegPlayed) {
    nextPhase = '플레이오프';
    if (!nextPlayoffs) {
      nextPlayoffs = initializePlayoffs(nextTeams,targetDate,jobs?.seed);
      nextPlayoffs.apronAtClose = nextTeams.filter(t => apronPay(t) > state.cba.secondApron).map(t => t.id);
      playoffsJustStarted = true;
      newLogs.unshift({
        id: `log-po-start-${Date.now()}`,
        date: targetDate,
        type: 'system',
        message: `${state.season} 정규시즌 82경기가 모두 종료되었습니다! 플레이인 토너먼트 대진이 확정되었습니다.`,
      });
    }
  } else if (targetDate >= `${state.seasonStartYear}-10-20`) {
    nextPhase = '정규시즌';
  } else if (targetDate >= `${state.seasonStartYear}-10-06`) {
    nextPhase = '프리시즌';
  } else {
    nextPhase = '트레이닝 캠프';
  }

  const finalTeams=nextTeams;
  const finalTeamMap=teamMap;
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
    nextPlayoffs?.stage ?? null,
    { teams:finalTeams,userTeamId:state.userTeamId,playoffs:nextPlayoffs }
  );
  if (scoutAdvance.inboxMessages.length > 0) {
    newInbox.unshift(...scoutAdvance.inboxMessages);
  }
  if (scoutAdvance.logs.length > 0) {
    newLogs.unshift(...scoutAdvance.logs);
  }

  let nextAwards = state.currentAwards;
  if (allRegPlayed && !nextAwards) {
    nextAwards = computeSeasonAwards(finalTeams, nextStats, state.season, state.seasonStartYear);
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

  let nextLockerRoom = state.lockerRoom;
  let nextDevelopment = state.development;
  if (userTeam) {
    const baseFo =
      nextFrontOffice ??
      createInitialFrontOfficeState(userTeam, finalTeams, state.cba, targetDate);
    nextFrontOffice = evaluateFrontOfficeProgress({
      frontOffice: baseFo,
      assessRecord: false,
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
      calendarApplied:true,
      userGamesSimulated: userNewResults.filter((r) => !r.isPreseason).length,
      newLogs,
    });
    if (userIdx >= 0) {
      finalTeams[userIdx] = devAdvance.team;
    }
    nextDevelopment = devAdvance.development;
  }

  const club=finalTeams.find(t=>t.id===state.userTeamId);
  if(club)nextFrontOffice=applyOwnerFeedback(club,nextFrontOffice);
  return {
    through:targetDate,
    jobs,
    teams: finalTeams,
    freeAgents: regularMarket,
    schedule: nextSchedule,
    nbaCup: nextCup,
    allStar: nextAllStar,
    showcaseResults: nextShowcaseResults,
    playerStats: nextStats,
    recentResults: [...newResults, ...state.recentResults].slice(0, 140),
    inbox: [...newInbox, ...updatedPrevInbox].slice(0, 80),
    leagueTrades: [...settled, ...state.leagueTrades].slice(0, 120),
    scouting: scoutAdvance.scouting,
    currentAwards: nextAwards,
    frontOffice: nextFrontOffice,
    lockerRoom: nextLockerRoom,
    development: nextDevelopment,
    deadlineMarket: windows,
    logs: [...newLogs, ...state.logs].slice(0, 200),
    gamePhase: nextPhase,
    playoffs: nextPlayoffs,
    latestUserGame: newResults[0] ?? null,
    gamesSimulated: newResults.length,
    newInboxCount: newInbox.length,
    aiTradeCount: settled.length,
    incomingOfferCount: incomingOfferRes.offers.length,
    scoutingCompletedCount: scoutAdvance.completedCount,
    combineJustUnlocked: scoutAdvance.combineJustUnlocked,
  };
}


// 중간에 멈춘 날짜도 캠프, 스카우팅, 선수 약속, 기사 발행에 같은 값을 사용한다.
function calendarPatch(sim: ReturnType<typeof runSimulationUntil>) {
  return {
    currentDate: sim.through,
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
    currentAwards: sim.currentAwards,
    frontOffice: sim.frontOffice,
    lockerRoom: sim.lockerRoom,
    development: sim.development,
    deadlineMarket: sim.deadlineMarket,
    jobs:sim.jobs,
    logs: sim.logs,
  };
}

function wireAlarm(state: GameStore) {
  if (!state.wire.stopOnNews || inactive(state)) return;
  return nextWireAlert(state.wire, state.userTeamId, state.currentDate);
}

// 날짜와 실제로 처리한 시점이 일치할 때만 기사를 연다. 직접 지휘한 당일 경기도 결과 목록에 남는다.
function wireNotice(alarm: ReturnType<typeof wireAlarm>, date: string): Partial<GameStore> {
  if (!alarm || date !== alarm.date) return {};
  return {
    activeTab: 'news',
    selectedNews: alarm.id,
    newsArrival: alarm.date + '/' + alarm.id,
    activeBoxScore: null,
    toast: { message: alarm.date + ' · ' + alarm.reason + ' · 뉴스에서 확인하세요.', tone: 'info' },
  };
}

function throughDate(state: GameStore, target: string) {
  const next = wireAlarm(state);
  const alarm = next && next.date <= target ? next : undefined;
  const date = alarm?.date ?? target;
  const finish = (sim: ReturnType<typeof runSimulationUntil>) => ({
    ...sim, notice: wireNotice(alarm, sim.through),
  });
  if (seasonClock.watching() && date >= addDaysIso(state.currentDate, 14)) {
    return seasonClock.play(calendarSteps(state, date, undefined, true), state.currentDate, date).then(finish);
  }
  return finish(runSimulationUntil(state, date));
}

// 경기일 사이에 멈춰도 원래 라운드의 종료일과 회복 일정을 유지한다.
// 라운드를 일찍 끝내거나 결산·시상·지명권 추첨을 미리 실행하지 않는다.
function beforePostseasonTarget(state: GameStore, target: string, alarm: ReturnType<typeof wireAlarm>) {
  const po = state.playoffs;
  if (!po || !alarm || alarm.date >= target) return;
  const date = alarm.date;
  const teams = structuredClone(state.teams);
  const medical = {
    userId: state.userTeamId, start: state.currentDate, results: [] as GameResult[],
    logs: [] as ActivityLog[], inbox: [] as InboxMessage[],
  };
  const playoffs = po.stage === 'complete' ? po : throughPlayoffDay(po, teams, date, medical);
  const adv = advanceScoutingByDate(state.scouting, state.upcomingDraftClass, date, playoffs.stage, {
    ...state, teams, playoffs,
  });
  if (adv.scouting && po.stage !== 'complete') adv.scouting.roundDue = roundEnd(po, state.currentDate);
  return {
    currentDate: date, playoffs, teams, scouting: adv.scouting,
    recentResults: [...medical.results, ...state.recentResults].slice(0, 140),
    inbox: [...adv.inboxMessages, ...medical.inbox, ...state.inbox].slice(0, 80),
    logs: [...medical.logs, ...adv.logs, ...state.logs].slice(0, 200),
    ...wireNotice(alarm, date),
  };
}

const stoppedNote = (date:string) => date+'까지 진행했습니다. 남은 일정은 이어서 진행할 수 있습니다.';

// 같은 경기·계약이 단건 조작과 묶음 진행 양쪽에서 한 번만 발행되도록 확정 지점에서 처리한다.
export const useGameStore = create<GameStore>((commit, get) => {
 const set=(update:Partial<GameStore>|((state:GameStore)=>Partial<GameStore>),signed?:CompletedFaSigning[])=>commit(prev=>{
   let patch=typeof update==='function'?update(prev):update;
   const next={...prev,...patch};
   if(!next.userTeamId)return patch;
   if(patch.wire) {
     const offers = patch.teams || patch.inbox || patch.currentDate ? reconcileOffers(next) : {};
     return {...patch,...offers,wire:patch.wire.asOf?patch.wire:openedWire({...next,...offers})};
   }
   if(!['jobs','frontOffice','currentDate','inbox','teams','schedule','leagueTrades','lockerRoom','scouting','freeAgency','offseason','currentAwards','deadlineMarket','recentResults','seasonHistory'].some(key=>Object.hasOwn(patch,key)))return patch;
   if (prev.playoffs && !next.offseason && next.currentDate > prev.currentDate) {
     const claims = finishWaiverWindow(next, next.currentDate);
     if (claims) {
       const resolved = {
         ...claims,
         logs: [...claims.logs, ...next.logs].slice(0,200),
         inbox: [...claims.inbox, ...next.inbox].slice(0,80),
       };
       patch = { ...patch, ...resolved };
       Object.assign(next, resolved);
     }
   }
   const workforce=updateEmployment(prev,next);
   const staffed={...next,...workforce};
   const offers = reconcileOffers(staffed);
   const after={...staffed,...offers};
   const wire=publishWire(prev,after,signed);
   return {...patch,...workforce,...offers,wire:employmentNews(prev,{...after,wire})};
 });
 const commands:GameStore={
  wire:emptyWire(),
  jobs:null,
  careerMove:async action=>{
    const result=jobAction(get(),action);
    if(!result.patch){
      set({toast:{message:result.error??'인사 조건을 다시 확인하세요.',tone:'error'}});
      return false;
    }
    set({...result.patch,toast:{message:result.message??'인사 처리 완료',tone:'success'}});
    await get().saveToSlot(0,'자동 저장 (AUTO)');
    return true;
  },
  careerNext:async (days=7)=>{
    const s=get();
    if(!inactive(s)||!s.userTeamId||s.liveMatch)return;
    if(s.freeAgency)await commands.finishFreeAgencyAndStartSeason(true);
    else if(s.offseason){
      if(['lottery','draft'].includes(s.offseason.stage))await commands.advanceDraft('remaining');
      else if(s.offseason.summer&&s.offseason.summer.phase!=='complete')await commands.summerAction({type:'all'});
      else await commands.enterFreeAgencyPhase();
    }else if(s.playoffs?.stage==='complete')await commands.startDraftLottery();
    else if(s.playoffs)await commands.simPlayoffRound();
    else await commands.advanceDays(Number.isFinite(days)?Math.min(365,Math.max(1,Math.floor(days))):7);
  },
  selectedNews:null,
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
  lastSummer:null,
  freeAgency: null,
  upcomingDraftClass: structuredClone(initialData.draft2027),
  activeEvent: null,
  inbox: [],
  selectedMessageId: null,
  prepReviewed: false,
  leagueTrades: [],
  userTradeBlockIds: [],
  counterOfferDraft: null,
  scouting: createInitialScoutingState(initialData.draft2027, 2027),
  currentAwards: null,
  seasonHistory: [],
  careerStats: {},
  hallOfFame: [],
  frontOffice: null,
  lockerRoom: null,
  development: null,
  deadlineMarket: null,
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

  selectTeam: async (teamId: string, generateFirstClass = false,openingId?:string,profile?:PersonalProfile,camp=false) => {
    const career = String(Date.now());
    const freshTeams = cloneInitialTeams(camp).map(t => ensureTeamLockerProfile(ensureTeamStaff({
      ...t, players: t.players.map(p => preparePlayer(p, career)),
    })));
    seedLedger(freshTeams,2027);
    const freshFAs:FreeAgent[] = cloneInitialFAs().map(f => ({ ...f, developmentProfile: detailFor(f, career) }));
    const openingLogs:ActivityLog[]=[];
    for(const t of freshTeams){
      const adjusted=arrangeOpening(t,freshFAs,initialData.cba,t.id===teamId?openingId:undefined);
      if(adjusted)openingLogs.push({id:'camp-'+t.id,date:initialData.meta.startDate,type:'system',message:'[개막 캠프] '+t.id+' · '+adjusted});
    }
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
    const freshJobs=createEmployment(freshTeams,teamId,freshFrontOffice,initialData.meta.startDate,career,profile);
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
    const freshDraftClass = generateFirstClass
      ? generateFutureDraftClass(2027, career)
      : startOpeningClass(initialData.draft2027, career);
    const initInbox = createInitialOnboardingInbox(team, initialData.cba, initialData.meta.startDate, initialData.meta.season);
    const initLog: ActivityLog = {
      id: `log-init-${Date.now()}`,
      date: initialData.meta.startDate,
      type: 'system',
      message: `[${team.name}] 단장으로 부임했습니다. 2027 드래프트는 ${generateFirstClass ? "자동 생성 140명" : "기본 명단 101명"}으로 시작합니다. 구단주(${freshFrontOffice.ownerTitle}) 시즌 미션 4개, 미디어 데이 기자회견, 산하 G-리그(${freshDevelopment.affiliateName}) 및 집중 훈련 슬롯 3개가 준비되었습니다.`,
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
      lastSummer:null,
      liveMatch:null,
      freeAgency: null,
      upcomingDraftClass: freshDraftClass,
      activeEvent: null,
      inbox: initInbox,
      selectedMessageId: initInbox[0]?.id ?? null,
      prepReviewed: false,
      leagueTrades: [],
      wire:emptyWire(),selectedNews:null,newsArrival:undefined,jobs:freshJobs,
      userTradeBlockIds: [],
      counterOfferDraft: null,
      scouting: startWorld(createInitialScoutingState(freshDraftClass, 2027),freshDraftClass),
      currentAwards: null,
      seasonHistory: [],
      careerStats: {},
      hallOfFame: [],
      frontOffice: publicFront(freshJobs,team,freshFrontOffice),
      lockerRoom: freshLockerRoom,
      development: freshDevelopment,
      deadlineMarket: freshDeadlineMarket,
      logs: [initLog,...openingLogs],
      activeTab: 'home',
      selectedPlayerId: null,
      profilePlayerId: null,
      activeBoxScore: null,
      toast: { message: `${team.name} 2026-27 프리시즌 시작! 소식함과 미디어 데이를 확인하세요.`, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  actOnNews:async action=>{
    const state=get();
    const {message,error,...changes}=changeDesk(state,action);
    if(error){set({toast:{message:error,tone:'error'}});return;}
    const lead=action.type==='lead'?state.freeAgents.find(f=>f.id===action.id):null;
    const selected=lead?agentPitch(state,lead).id:action.type==='open'?action.id:null;
    set({...changes,...(selected?{activeTab:'news' as const,selectedNews:selected}:{}),
      ...(message?{toast:{message,tone:'info' as const}}:{})});
    if(!['open','read'].includes(action.type))await get().saveToSlot(0,'자동 저장 (AUTO)');
  },

  watchProspect: async(id)=>{
    const {scouting}=get();
    if(!scouting)return;
    const next=toggleWatch(scouting,id);
    if(next===scouting)return;
    set({scouting:next});
    await get().saveToSlot(0,'자동 저장 (AUTO)');
  },

  assignScout: async (scoutId, prospectId) => {
    const state = get();
    if (!state.scouting || state.offseason) return;
    const prospect = state.upcomingDraftClass.find((p) => p.id === prospectId) ?? state.scouting.world?.members[prospectId]?.player;
    if (!prospect || !state.scouting.reports[prospectId]) return;

    const res = assignScoutToProspect(state.scouting, scoutId, prospect, state.currentDate);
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

  dispatchItinerary: async (scoutId,ids) => {
    const {scouting,upcomingDraftClass,offseason,currentDate}=get();
    if (!scouting || offseason) return;
    const list=ids.flatMap(id=>upcomingDraftClass.find(v=>v.id===id) ?? []);
    if (ids.length!==list.length) return;
    const plan=planScoutingTrip(scouting,scoutId,list,currentDate);
    if (plan.error) {
      set({toast:{message:plan.error,tone:'error'}});
      return;
    }
    const message='스카우트 파견 · '+ids.length+'명 · '+plan.days+'일 · '+addDaysIso(currentDate,plan.days)+' 종료 예정';
    set({scouting:plan.scouting,toast:{message,tone:'success'},logs:[{id:'trip-'+scoutId+'-'+Date.now(),
      date:currentDate,type:'system' as const,message},...get().logs].slice(0,200)});
    await get().saveToSlot(0,'자동 저장 (AUTO)');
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

  advanceScoutEvent: async () => {
    const state=get();
    if (!state.scouting || state.offseason) return;
    const due=nextScoutDate(state.scouting);
    if (!due) return;
    const alarm = wireAlarm(state);
    const requested = due > state.currentDate ? due : state.currentDate;
    const currentDate = alarm && alarm.date < requested ? alarm.date : requested;
    if (!state.playoffs) {
      await get().advanceDays(Math.ceil((Date.parse(currentDate)-Date.parse(state.currentDate))/86400000));
      return;
    }
    if(state.liveMatch)return;
    const roundDue=roundEnd(state.playoffs,state.currentDate);
    const po=state.playoffs;
    if(po.stage!=='complete' && (currentDate>roundDue || po.series.some(v=>!v.winnerId&&dueGame(po,v,state.currentDate)<currentDate))) {
      set({activeTab:'standings',toast:{message:'다음 파견 보고 전에 플레이오프 라운드를 먼저 진행하세요.',tone:'info'}});
      return;
    }
    const adv=advanceScoutingByDate(state.scouting,state.upcomingDraftClass,currentDate,state.playoffs.stage,state);
    if (adv.scouting && state.playoffs.stage!=='complete') {
      adv.scouting.roundDue=roundDue;
    }
    set({currentDate, scouting:adv.scouting, playoffs:po.roundStart?po:{...po,roundStart:state.currentDate}, inbox:[...adv.inboxMessages,...state.inbox].slice(0,80),
      logs:[...adv.logs,...state.logs].slice(0,200),
      toast:{message:adv.inboxMessages[0]?.subject ?? '스카우팅 일정 완료',tone:'info'},
      ...wireNotice(alarm,currentDate),
    });
    await get().saveToSlot(0,'자동 저장 (AUTO)');
  },

  interviewFollowUp: async (id,topic) => {
    const {scouting,upcomingDraftClass,offseason}=get();
    const rep=scouting?.reports[id];
    const w=rep?.workout;
    const player=upcomingDraftClass.find(v=>v.id===id);
    if (!scouting || !player || !rep || !w || w.topic===topic || w.followUp || offseason) return;
    const followUp={topic,answer:answerInterview(player,topic)};
    set({scouting:{...scouting,reports:{...scouting.reports,[id]:{...rep,workout:{...w,followUp}}}}});
    await get().saveToSlot(0,'자동 저장 (AUTO)');
  },

  inviteToPrivateWorkout: async (prospectId,focus='shooting',topic='role') => {
    const state = get();
    if (!state.scouting || !state.userTeamId) return;
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    const prospect = state.upcomingDraftClass.find((p) => p.id === prospectId);
    if (!userTeam || !prospect) return;

    const res = inviteProspectToPrivateWorkout({
      scouting: state.scouting,
      prospect,
      focus,
      topic,
      postseason: Boolean(state.playoffs),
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
      message: res.message,
    };
    set({scouting:res.scouting,logs:[log,...state.logs].slice(0,200),toast:{message:res.message,tone:'info'}});
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  toggleBigBoardProspect: async (prospectId) => {
    const state = get();
    if (!state.scouting) return;
    if (!state.scouting.reports[prospectId]) return;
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
      openingPanel: undefined,
      userTeamId: null,
      jobs:null,
      teams:cloneInitialTeams(),
      cba:initialData.cba,
      liveMatch:null,
      selectedPlayerId: null,
      profilePlayerId: null,
      counterOfferDraft: null,
      activeBoxScore: null,
      activeEvent: null,
    });
  },

  setActiveTab: (tab) => set({ activeTab: tab, openingPanel: undefined }),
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
    if (!state.userTeamId||state.offseason) return;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    const fa = state.freeAgents.find((f) => f.id === faId);
    if (teamIdx < 0 || !fa) return;

    const team = state.teams[teamIdx];
    const stdCount = team.players.filter((p) => !p.isTwoWay).length;
    const twCount = team.players.filter((p) => p.isTwoWay).length;

    if (isTwoWay && signedService(fa,team.id,state.seasonStartYear).total>=4){
      set({toast:{message:'NBA 경력 4년 이상인 선수는 투웨이 계약 자격이 없습니다.',tone:'error'}});return;
    }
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
    const projectedApron = apronPay(team,projectedPayroll);
    if (team.hardCap === '1st' && projectedApron > state.cba.firstApron) {
      set({ toast: { message: '1st Apron 하드캡 초과로 계약할 수 없습니다.', tone: 'error' } });
      return;
    }
    if (team.hardCap === '2nd' && projectedApron > state.cba.secondApron) {
      set({ toast: { message: '2nd Apron 하드캡 초과로 계약할 수 없습니다.', tone: 'error' } });
      return;
    }

    const newPlayer: Player = {
      id: fa.rookieMeta?.careerId ?? fa.careerId??detailFor(fa).origin,
      serviceRecord:signedService(fa,team.id,state.seasonStartYear),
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
      developmentProfile: detailFor(fa),
      rookieMeta: fa.rookieMeta,
      gLeagueStats:fa.gLeagueStats,
      gLeagueAdaptationGames:fa.gLeagueStats?.gp?3:0,
      ...medicalRecord(fa),
      contractHistory:[...(fa.contractHistory??[]),{
        date:state.currentDate,season:state.season,type:'fa_signing',teamAbbr:team.abbr,
        annualSalary:isTwoWay ? state.cba.twoWaySalary : salary,
        summary:isTwoWay ? '시즌 중 투웨이 영입' : '시즌 중 FA 계약',
      }],
      contractEndYear:state.seasonStartYear+1,
      injury:fa.injury??null,
    };

    const nextPlayers = [...team.players, newPlayer];
    const nextTeam: Team = {
      ...team,
      players: nextPlayers,
      payroll: projectedPayroll,
      teamOvr: computeTeamOvr(nextPlayers),
    };

    convertMle(nextTeam,state.cba);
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

  clubMove:async(move)=>{
    const s=get();
    if(!s.userTeamId||s.offseason||s.playoffs){
      set({toast:{message:'구단 면담은 캠프부터 정규시즌까지 진행할 수 있습니다.',tone:'info'}});return false;
    }
    const teams=s.teams.map(t=>t.id===s.userTeamId?structuredClone(t):t);
    const t=teams.find(v=>v.id===s.userTeamId)!;
    try{
      const result=clubAction(t,s.frontOffice,s.cba,s.currentDate,move,s.scouting);
      const frontOffice=applyOwnerFeedback(t,s.frontOffice);
      const lockerRoom=s.lockerRoom?{...s.lockerRoom,teamChemistry:t.chemistry??s.lockerRoom.teamChemistry,
        lockerMorale:Math.round(t.players.reduce((n,p)=>n+(p.morale??65),0)/Math.max(1,t.players.length))}:null;
      const item:ActivityLog={id:'club-'+Date.now(),date:s.currentDate,type:'system',message:'[구단 관계] '+result.said+' · '+result.reply};
      set({teams,frontOffice,lockerRoom,logs:move.action==='ask'?s.logs:[item,...s.logs].slice(0,200)});
      await get().saveToSlot(0,'자동 저장 (AUTO)');
      return true;
    }catch(err){
      set({toast:{message:err instanceof Error?err.message:'면담 조건을 확인하세요.',tone:'error'}});return false;
    }
  },
  changeBudget:async(plan)=>{
    const s=get();
    if(!s.userTeamId||s.offseason&&!s.freeAgency)return;
    const teams=s.teams.map(t=>t.id===s.userTeamId?{...t,finance:{...book(t),plan:{...plan}}}:t);
    set({teams,toast:{message:'운영 예산과 입장권 정책을 변경했습니다.',tone:'success'}});
    await get().saveToSlot(0,'자동 저장 (AUTO)');
  },
  extendContract:async(id,offer,sign)=>{
    const s=get();
    if(!s.userTeamId||s.offseason&&!s.freeAgency)return;
    const teams=structuredClone(s.teams),t=teams.find(v=>v.id===s.userTeamId)!,p=t.players.find(v=>v.id===id);
    if(!p)return;
    try{
      const message=negotiateExtension(t,p,offer,{year:s.seasonStartYear,date:s.currentDate,cba:s.cba,history:s.seasonHistory},sign);
      const log:ActivityLog={id:'extension-'+Date.now(),type:sign?'signing':'system',date:s.currentDate,message:p.name+' · '+message};
      set({teams,logs:[log,...s.logs].slice(0,200),toast:{message,tone:sign?'success':'info'}});
      await get().saveToSlot(0,'자동 저장 (AUTO)');
    }catch(error){set({toast:{message:String(error instanceof Error?error.message:error),tone:'error'}})}
  },
  waivePlayer: async (playerId,stretch=false) => {
    const state = get();
    if (!state.userTeamId) return;
    const teamIdx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (teamIdx < 0) return;

    const team = state.teams[teamIdx];
    const player = team.players.find((p) => p.id === playerId);
    if (!player) return;

    const nextPlayers = team.players.filter((p) => p.id !== playerId);
    if(state.offseason&&!state.freeAgency){
      set({toast:{message:'드래프트·서머리그 중에는 해당 화면에서 로스터를 조정하세요.',tone:'info'}});return;
    }
    const nextTeam: Team = {
      ...team,players:nextPlayers,teamOvr:computeTeamOvr(nextPlayers),starterIds:team.starterIds?.filter(v=>v!==playerId)
    };
    const addedDeadCap=bookRelease(nextTeam,player,state.seasonStartYear,stretch?'스트레치 방출':'웨이브',stretch,0,state.currentDate);
    nextTeam.payroll=payroll(nextTeam);
    if(team.people){nextTeam.people=structuredClone(team.people);movedPlayer(nextTeam,player,state.currentDate)}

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
        developmentProfile: detailFor(player),
        rookieMeta: player.rookieMeta,
        gLeagueStats:player.gLeagueStats,
        ...medicalRecord(player),contractHistory:player.contractHistory,careerId:player.id,
        serviceRecord:player.serviceRecord,serviceYears:player.serviceRecord?.total,injury:player.injury,
      };
      nextFreeAgents = [returnedFA, ...state.freeAgents];
    }

    const issue = reservedIssue([nextTeam], nextFreeAgents, state.freeAgency, state.cba);
    if (issue) {
      set({ toast: { message: issue, tone: 'error' } });
      return;
    }

    const log: ActivityLog = {
      id: `log-waive-${Date.now()}`,
      date: state.currentDate,
      type: 'waive',
      message: `${player.name} ${useWaiverWire ? '48시간 웨이버 공시' : '웨이브 처리'}${addedDeadCap > 0 ? ` (데드캡 +${formatMoney(addedDeadCap)})` : ' (투웨이 슬롯 확보)'}`,
    };

    set({
      teams: nextTeams,
      freeAgents: nextFreeAgents,
      deadlineMarket: nextMarket,
      userTradeBlockIds: state.userTradeBlockIds.filter((id) => id !== playerId),
      logs: [log, ...state.logs],
      selectedPlayerId: state.selectedPlayerId === playerId ? null : state.selectedPlayerId,
      toast: {
        message: useWaiverWire
          ? `${player.name} 48시간 웨이버 공시 완료 (타 구단 클레임 시 데드캡 절감)`
          : `${player.name} 웨이브 완료`,
        tone: 'info',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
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
    const check = validateMultiTeamTradeCBA(teamsMap, offer.proposal, state.cba, state.currentDate, state.seasonStartYear);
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
      false,state.cba
    );

    const issue = reservedIssue(nextTeams.filter(t => offer.proposal.teamIds.includes(t.id)),
      state.freeAgents, state.freeAgency, state.cba);
    if (issue) {
      set({ toast: { message: issue, tone: 'error' } });
      return;
    }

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

    const teams = state.teams.map(t => ({ ...t }));
    const user = teams.find(t => t.id === state.userTeamId);
    const partner = teams.find(t => t.id === offer.proposingTeamId);
    if (user && partner) remember(user,partner,{ date: state.currentDate, text: '받은 트레이드 제안 거절', delta: 0 });
    set({
      teams,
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
    if (!msg || !offer || offer.status !== 'pending' || state.currentDate > offer.expiresDate) return;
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

  proposeTrade: async (proposal) => {
    if(get().offseason&&!get().freeAgency){set({toast:{message:'드래프트 당일 거래는 드래프트 화면에서, 일반 거래는 FA 개장 후에 진행하세요.',tone:'info'}});return}
    const state = get();
    const teams = negotiate(state,proposal,sourceOffer(state,proposal));
    if (!teams) {
      set({ toast: { message: '협상 기한과 자산 보유 상태를 다시 확인하세요.', tone: 'info' } });
      return;
    }
    set({ teams });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  executeMultiTeamTrade: async (proposal) => {
    const state = get();
    if (!state.userTeamId || (state.offseason&&!state.freeAgency) || !canSign(state,proposal)) {
      set({ toast: { message: '조건이 달라졌거나 합의가 만료됐습니다. 새로 제안하세요.', tone: 'info' } });
      return false;
    }

    const { teams: nextTeams, record } = applyMultiTeamTrade(
      state.teams,
      proposal,
      state.currentDate,
      state.season,
      false,state.cba
    );

    const issue = reservedIssue(nextTeams.filter(t => proposal.teamIds.includes(t.id)),
      state.freeAgents, state.freeAgency, state.cba);
    if (issue) {
      set({ toast: { message: issue, tone: 'error' } });
      return false;
    }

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
        ? `[공식 발표 · ${record.teams.length}팀 빅딜] ${record.headline}`
        : `[공식 발표] ${record.headline}`,
      body:
        `NBA 사무국이 ${record.teams.join(', ')} 간 ${record.isMultiTeam ? record.teams.length+'팀 다자간 ' : ''}트레이드를 공식 승인했습니다.\n\n` +
        `${bodyLines.join('\n\n')}\n\n` +
        `새로 합류한 선수들은 즉시 출전이 가능합니다. [전술 & 로테이션] 탭에서 스타팅 5를 재점검해 주세요.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'tactics',
      quickLinkLabel: '라인업 조정하기',
    };

    // If executed as a Counter Offer to an existing Inbox offer, resolve that Inbox item
    const draftMsgId = sourceOffer(state, proposal, true)?.inboxMessageId;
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

    set({
      teams: nextTeams,
      leagueTrades: [record, ...state.leagueTrades].slice(0, 120),
      userTradeBlockIds: state.userTradeBlockIds.filter((id) => !movedUserIds.has(id)),
      counterOfferDraft: null,
      inbox: [tradeMail, ...baseInbox].slice(0, 80),
      logs: [log, ...state.logs].slice(0, 200),
      toast: {
        message: draftMsgId
          ? `역제안 수정 협상 성사! (${record.teams.join(' ↔ ')})`
          : record.isMultiTeam
            ? `${record.teams.length}팀 다자간 트레이드 성사!`
            : `${record.teams.join(' ↔ ')} 트레이드 성사!`,
        tone: 'success',
      },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
    return true;
  },

  setMinutePlan:async(instructions)=>{
    const state=get(),team=state.teams.find(t=>t.id===state.userTeamId);
    if(!team||state.liveMatch||state.offseason||state.freeAgency)return;
    if(!validInstructions(team,instructions)){
      set({toast:{tone:'error',message:'최대 5명의 목표 출전 시간을 4~40분 사이로 지정하세요.'}});return;
    }
    const minutePlan=Object.keys(instructions).length?{...instructions}:undefined;
    set({teams:state.teams.map(t=>t===team?{...team,minutePlan}:t),
      toast:{tone:'success',message:minutePlan?'출전 시간 지시를 저장했습니다.':'코치의 기본 로테이션으로 돌아갑니다.'}});
    await get().saveToSlot(0,'자동 저장 (AUTO)');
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

  hireHeadCoach: async candidateId => {
    const person=get().jobs?.people[candidateId];
    if(person)await get().careerMove({type:'offerCoach',id:person.id,salary:person.salary,years:person.years});
  },

  hireStaffMember: async (candidateId) => {
    const state = get();
    if (!state.userTeamId) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const baseFo =
      state.frontOffice ??
      createInitialFrontOfficeState(state.teams[idx], state.teams, state.cba, state.currentDate);
    if(state.teams[idx].coach.interimUntil&&baseFo.staffMarket.some(v=>v.id===candidateId&&v.role==='offense_coord')){
      set({toast:{message:'감독 대행 중인 코치는 정식 감독 선임 뒤 교체할 수 있습니다.',tone:'error'}});
      return;
    }
    const res = hireAssistantStaffFromMarket({
      frontOffice: baseFo,
      team: state.teams[idx],
      candidateId,
      currentDate: state.currentDate,
    });
    if (!res.ok) {
      set({ toast: { message: res.note, tone: 'error' } });
      return;
    }

    const nextTeams = structuredClone(state.teams);
    nextTeams[idx] = structuredClone(res.team);
    reconcilePacts(nextTeams[idx],state.currentDate);
    recordBond(nextTeams[idx],staffKey(candidateId),GM,state.currentDate,res.note,2,3,0);
    recordBond(nextTeams[idx],staffKey(candidateId),coachId(nextTeams[idx]),state.currentDate,'신임 스태프의 첫 회의',1,2,0);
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

    const positive=(choice.moraleDelta??0)>0;
    recordBond(res.team,playerKey(topic.playerId),GM,state.currentDate,topic.playerName+' 면담 · '+choice.label,positive?5:-2,positive?1:3,positive?-5:5);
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

  answerPressConference: async (submitted) => {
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
    const choice = activePress.choices.find(c=>c.id===submitted.id);
    if (!choice) return;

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

    const publicity='기자회견 · '+choice.label;
    const impact=Math.sign(choice.moraleDelta??choice.chemistryDelta??0);
    const target=activePress.targetPlayerId?playerKey(activePress.targetPlayerId):coachId(res.team);
    recordBond(res.team,target,GM,state.currentDate,publicity,impact*4,impact*2,-impact*5);
    if(res.trustDelta)recordBond(res.team,ownerId(res.team),GM,state.currentDate,publicity,res.trustDelta,0,-res.trustDelta);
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

  recruitTwoWay:async(id)=>{
    const state=get(),t=state.teams.find(t=>t.id===state.userTeamId);
    if(!t||state.offseason||state.playoffs||state.liveMatch||!id)return;
    const next=structuredClone(t),date=state.currentDate,market=[...state.freeAgents];
    const signed=fillTwoWay(next,market,state.cba,state.seasonStartYear,date,state.playerStats,id);
    if(!signed){set({toast:{message:'투웨이 계약 조건을 다시 확인하세요.',tone:'error'}});return}
    const message=signed.name+' · 시즌 잔여 투웨이 계약 체결';
    set({teams:state.teams.map(v=>v===t?next:v),freeAgents:market,logs:[{id:'tw-sign-'+id+'-'+date,date,message,type:'signing' as const},...state.logs].slice(0,200),toast:{message,tone:'success'}});
    await get().saveToSlot(0,'자동 저장 (AUTO)');
  },

  promoteTwoWay:async(id,years)=>{
    const state=get();
    const t=state.teams.find(t=>t.id===state.userTeamId);
    if(!t||state.offseason||state.playoffs||state.liveMatch||![1,2].includes(years))return;
    const next=structuredClone(t),date=state.currentDate;
    const blocked=convertTwoWay(next,id,state.cba,state.seasonStartYear,date,years);
    if(blocked){set({toast:{message:blocked,tone:'error'}});return}
    const player=next.players.find(v=>v.id===id)!;
    const message=player.name+' · '+years+'년 정규 계약 전환 완료';
    set({teams:state.teams.map(v=>v===t?next:v),logs:[{id:'promote-'+id+'-'+date,date,message,type:'signing' as const},...state.logs].slice(0,200),toast:{message,tone:'success'}});
    await get().saveToSlot(0,'자동 저장 (AUTO)');
  },

  sendPlayerToGLeague: async (playerId) => {
    const state = get();
    if (!state.userTeamId || state.liveMatch || state.offseason) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const userTeam = state.teams[idx];
    const res = assignPlayerToGLeague(userTeam, playerId, state.currentDate);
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

  planRecall: async (club, id, index, seen, wait) => {
    const state = get();
    if (!state.userTeamId || club !== state.userTeamId || state.liveMatch || state.offseason || state.playoffs) return;
    const team = state.teams.find(t=>t.id===club);
    const next = team && setRecallPlan(team, state.currentDate, id, index, seen, wait);
    if (!next) {
      set({toast:{message:'현재 파견과 남은 일정을 다시 확인하세요.',tone:'error'}});
      return;
    }
    const name = next.affiliateLog.entries[index].name;
    const message = name + (wait ? ' 선수가 산하팀에서 '+wait+'경기 더 출전하면 자동 소집합니다.' : ' 선수의 소집 예약을 취소했습니다.');
    set({
      teams:state.teams.map(t=>t===team?next:t),
      logs:[{ id: 'plan-recall-'+id+'-'+ Date.now(),date:state.currentDate,type:'system' as const,message },...state.logs].slice(0,200),
      toast:{message,tone:'success'}
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  recallFromGLeague: async (playerId) => {
    const state = get();
    if (!state.userTeamId || state.liveMatch || state.offseason) return;
    const idx = state.teams.findIndex((t) => t.id === state.userTeamId);
    if (idx < 0) return;

    const userTeam = state.teams[idx];
    const res = recallPlayerFromGLeague(userTeam, playerId, state.currentDate);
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

  negotiatePlayerBuyout: async (playerId) => {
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

    const result = throughDate(state, targetDate);
    const sim = result instanceof Promise ? await result : result;
    const stopped=sim.through<targetDate;
    let nextInbox = sim.inbox;

    // Guarantee fresh incoming offer when landing in War Room so the inbox is immediately actionable
    if (!stopped && target === 'warroom') {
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
      ...calendarPatch(sim),
      inbox:nextInbox,
      activeTab: stopped?state.activeTab:'trade',
      toast: {
        message: stopped ? stoppedNote(sim.through) :
          target === 'warroom'
            ? `🔥 트레이드 데드라인 워룸(${targetDate}) 도착! 긴급 오퍼와 셀러 패닉 매물을 확인하세요.`
            : `💼 바이아웃 마켓 시즌(${targetDate}) 개장! 웨이버 와이어와 바이아웃 베테랑을 확인하세요.`,
        tone: 'success',
      },
      ...sim.notice,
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
    const result = throughDate(state,cal.allStarStartDate);
    const sim = result instanceof Promise ? await result : result;
    const stopped=sim.through<cal.allStarStartDate;
    set({
      ...calendarPatch(sim),
      gamePhase: stopped ? sim.gamePhase : '올스타 브레이크',
      activeTab: stopped ? state.activeTab : 'allstar',
      toast: {
        message: stopped ? stoppedNote(sim.through) : `⭐ ${state.seasonStartYear + 1} NBA 올스타 브레이크(${cal.allStarStartDate}) 도착! 24인 공식 명단이 확정되었습니다.`,
        tone: 'success',
      },
      ...sim.notice,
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
    if (state.playoffs || state.offseason || state.freeAgency) return;
    const lastReg = [...state.schedule].reverse().find((g) => !g.isPreseason && g.countsForStandings !== false);
    const requestedDate = addDaysIso(state.currentDate, days);
    const endDate =
      lastReg && lastReg.date >= state.currentDate && lastReg.date < requestedDate
        ? lastReg.date
        : requestedDate;
    const context=inactive(state)?{...state,userTeamId:null}:state;
    const result = throughDate(context, endDate);
    const sim = result instanceof Promise ? await result : result;
    const targetDate=sim.through;
    const elapsed = Math.round((Date.parse(targetDate) - Date.parse(state.currentDate)) / 86400000);

    set({
      ...calendarPatch(sim),
      toast: {
        message:
          sim.incomingOfferCount > 0
            ? `${targetDate} (+${elapsed}일 · 📩 AI 단장 트레이드 오퍼 ${sim.incomingOfferCount}건 도착! 소식함 확인)`
            : sim.scoutingCompletedCount > 0
              ? `${targetDate} (+${elapsed}일 · 📋 스카우팅 리포트 ${sim.scoutingCompletedCount}건 도착! 소식함 확인)`
              : sim.aiTradeCount > 0
                ? `${targetDate} (+${elapsed}일 · 🔥 리그 AI 트레이드 ${sim.aiTradeCount}건 발생! 소식함 확인)`
                : sim.newInboxCount > 0
                  ? `${targetDate} (+${elapsed}일 · 새 소식 ${sim.newInboxCount}통 도착!)`
                  : `${targetDate} (+${elapsed}일 · 내 팀 ${sim.gamesSimulated}경기 진행)`,
        tone:
          sim.incomingOfferCount > 0 || sim.scoutingCompletedCount > 0 || sim.aiTradeCount > 0
            ? 'success'
            : 'info',
      },
      ...sim.notice,
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  simNextUserGame: async () => {
    const state = get();
    if (state.playoffs || state.offseason || state.freeAgency) return;
    if (!state.userTeamId) return;
    const nextGame = state.schedule.find(
      (g) => !g.played && (g.homeTeamId === state.userTeamId || g.awayTeamId === state.userTeamId)
    );
    if (!nextGame) {
      set({ toast: { message: '정규시즌 일정이 모두 완료되었습니다. 순위표 탭에서 플레이오프를 진행하세요!', tone: 'info' } });
      return;
    }
    if (state.liveMatch) return;
    const pending = throughDate(state, nextGame.date);
    const sim = pending instanceof Promise ? await pending : pending;
    const stopped = sim.through < nextGame.date;
    set({
      ...calendarPatch(sim),
      activeBoxScore: stopped ? null : sim.latestUserGame,
      toast: {
        message: stopped ? stoppedNote(sim.through) : sim.latestUserGame
          ? `경기 종료: ${sim.latestUserGame.awayTeamId} ${sim.latestUserGame.awayScore} - ${sim.latestUserGame.homeScore} ${sim.latestUserGame.homeTeamId}${sim.scoutingCompletedCount > 0 ? ` · 스카우팅 ${sim.scoutingCompletedCount}건 완료` : ''}${sim.aiTradeCount > 0 ? ` · 리그 트레이드 ${sim.aiTradeCount}건` : ''}`
          : `${nextGame.date} 시뮬레이션 완료`,
        tone: 'success',
      },
      ...sim.notice,
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  startLiveNextGame: async () => {
    const state = get();
    if (!state.userTeamId || state.liveMatch || state.playoffs || state.offseason || state.freeAgency) return;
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
    if (dayBefore > state.currentDate) {
      const pending = throughDate(state, dayBefore);
      const pre = pending instanceof Promise ? await pending : pending;
      set({ ...calendarPatch(pre), ...pre.notice });
      if (pre.through < dayBefore || pre.notice.newsArrival) {
        await get().saveToSlot(0, '자동 저장 (AUTO)');
        return;
      }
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

  startLivePlayoffGame: async (seriesId) => {
    const state = get();
    if (!state.userTeamId || !state.playoffs) return;
    const s = state.playoffs.series.find((x) => x.id === seriesId);
    if (!s || s.winnerId) return;
    if (s.highSeedId !== state.userTeamId && s.lowSeedId !== state.userTeamId) return;

    if(state.liveMatch)return;
    const stop = beforePostseasonTarget(state, dueGame(state.playoffs, s, state.currentDate), wireAlarm(state));
    if (stop) {
      set(stop);
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return;
    }
    const liveSession=playoffMatch(state.playoffs,s,state.teams,state.userTeamId,state.currentDate);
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

    if(live.mode==='summer'){
      await get().summerAction({type:'round',live});
      return;
    }
    const result = liveMatchToGameResult(live);

    if (live.mode === 'schedule') {
      const overrides = new Map<string, GameResult>([[live.gameId, result]]);
      const sim = runSimulationUntil(state, live.date, overrides);
      set({
        ...calendarPatch(sim),
        liveMatch: null,
        activeBoxScore: result,
        toast: {
          message: `📺 실시간 지휘 경기 확정: ${result.awayTeamId} ${result.awayScore} - ${result.homeScore} ${result.homeTeamId}`,
          tone: 'success',
        },
        ...wireNotice(wireAlarm(state), live.date),
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return;
    }

    // Playoff single-game commit
    if (live.mode === 'playoff' && state.playoffs && live.playoffSeriesId) {
      const postseasonTeams=structuredClone(state.teams);
      const medicalLogs:ActivityLog[]=[], medicalInbox:InboxMessage[]=[], results:GameResult[]=[];
      const medical={userId:state.userTeamId,logs:medicalLogs,inbox:medicalInbox,start:state.currentDate,results};
      const nextPo=throughPlayoffDay(state.playoffs,postseasonTeams,live.date,medical,result);
      const s = nextPo.series.find((x) => x.id === live.playoffSeriesId);
      if (s) {
        const poLog: ActivityLog = {
          id: `log-po-live-${Date.now()}`,
          date: live.date,
          type: 'game',
          message: `[플레이오프 실시간 지휘] ${live.roundLabel ?? s.label}: ${result.awayTeamId} ${result.awayScore} - ${result.homeScore} ${result.homeTeamId} (시리즈 ${s.highSeedId} ${s.highWins}-${s.lowWins} ${s.lowSeedId})`,
        };

        const adv=advanceScoutingByDate(state.scouting,state.upcomingDraftClass,live.date,nextPo.stage,{...state,teams:postseasonTeams,playoffs:nextPo});
        set({
          currentDate: live.date,
          playoffs: nextPo,
          teams:postseasonTeams,
          scouting:adv.scouting,
          inbox:[...medicalInbox,...adv.inboxMessages,...state.inbox].slice(0,80),
          recentResults: [...results, ...state.recentResults].slice(0, 140),
          logs: [poLog,...medicalLogs,...adv.logs, ...state.logs].slice(0, 200),
          liveMatch: null,
          activeBoxScore: result,
          toast: {
            message: s.winnerId
              ? `🏆 ${s.label} 시리즈 종료! (${s.winnerId} 진출)`
              : `📺 ${live.roundLabel} 종료 — 시리즈 ${s.highSeedId} ${s.highWins}-${s.lowWins} ${s.lowSeedId}`,
            tone: 'success',
          },
          ...wireNotice(wireAlarm(state), live.date),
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
    if (state.playoffs || state.offseason || state.freeAgency) return;
    const lastReg = [...state.schedule].reverse().find((g) => !g.isPreseason && g.countsForStandings !== false);
    const endDate = lastReg?.date ?? `${state.seasonStartYear + 1}-04-11`;
    const result = throughDate(state,endDate);
    const sim = result instanceof Promise ? await result : result;
    const stopped=sim.through<endDate;
    set({
      ...calendarPatch(sim),
      activeTab: stopped ? state.activeTab : 'standings',
      toast: {
        message: stopped ? stoppedNote(sim.through) :
          sim.aiTradeCount > 0
            ? `${state.season} 정규시즌 82경기 완료! (어워드 발표 & AI 트레이드 ${sim.aiTradeCount}건)`
            : `${state.season} 정규시즌 82경기 완료! 어워드 발표 및 플레이오프가 시작됩니다.`,
        tone: 'success',
      },
      ...sim.notice,
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  simPlayoffRound: async () => {
    const state = get();
    if (state.liveMatch || !state.playoffs || state.playoffs.stage==='complete') return;
    const nextDate=roundEnd(state.playoffs,state.currentDate);
    const alarm = wireAlarm(state);
    const stop = beforePostseasonTarget(state, nextDate, alarm);
    if (stop) {
      set(stop);
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return;
    }
    const postseasonTeams=structuredClone(state.teams);
    const medical={userId:state.userTeamId,logs:[] as ActivityLog[],inbox:[] as InboxMessage[],start:state.currentDate,results:[] as GameResult[]};
    const nextPo=advancePlayoffRound(state.playoffs,postseasonTeams,nextDate,medical);

    // Advance scouting & trigger May Chicago Draft Combine during playoffs
    const scoutAdv = advanceScoutingByDate(
      state.scouting,
      state.upcomingDraftClass,
      nextDate,
      nextPo.stage,
      {...state,teams:postseasonTeams,playoffs:nextPo}
    );
    if (scoutAdv.scouting) scoutAdv.scouting.roundDue=undefined;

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
        finalAwards = computeSeasonAwards(state.teams, state.playerStats, state.season, state.seasonStartYear);
      }
      const finalsSeries = nextPo.series.find((s) => s.round === 4);
      const runnerUpId =
        finalsSeries && nextPo.championId
          ? finalsSeries.highSeedId === nextPo.championId
            ? finalsSeries.lowSeedId
            : finalsSeries.highSeedId
          : null;
      const runnerUpTeam = runnerUpId ? state.teams.find((t) => t.id === runnerUpId) : null;

      const userTeam = inactive(state) ? undefined : state.teams.find((t) => t.id === state.userTeamId);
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
        league:seasonReport(state.teams,state.playerStats,state.cba,state.schedule),
        season: state.season,
        seasonStartYear: state.seasonStartYear,
        championId: nextPo.championId,
        championName: champTeam?.name ?? '-',
        runnerUpId,
        runnerUpName: runnerUpTeam?.name ?? '-',
        finalsMvp: nextPo.finalsMvp,
        userTeamId: userTeam?.id ?? '',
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
        [...state.freeAgents, ...pendingPros(state.deadlineMarket).map(v => v.player)],
        state.seasonStartYear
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

    const userTeamForPo = postseasonTeams.find((t) => t.id === state.userTeamId);
    const nextFoPo =
      userTeamForPo && state.frontOffice
        ? evaluateFrontOfficeProgress({
            frontOffice: state.frontOffice,
            post: state.jobs?.posts[userTeamForPo.id],
            assessRecord: nextPo.stage !== state.playoffs.stage && playedInRound(state.playoffs, userTeamForPo.id),
            team: userTeamForPo,
            allTeams: postseasonTeams,
            cba: state.cba,
            nbaCup: state.nbaCup,
            playoffs: nextPo,
            currentDate: nextDate,
          })
        : state.frontOffice;

    set({
      currentDate: nextDate,
      gamePhase: nextPo.stage === 'complete' ? '오프시즌' : '플레이오프',
      playoffs: nextPo,
      recentResults:[...medical.results,...state.recentResults].slice(0,140),
      teams:postseasonTeams,
      scouting: scoutAdv.scouting,
      currentAwards: finalAwards,
      seasonHistory: nextHistory,
      careerStats: nextCareer,
      frontOffice: nextFoPo,
      inbox: [...extraInbox,...medical.inbox, ...state.inbox].slice(0, 80),
      logs: [
        ...medical.logs,...scoutAdv.logs,
        { id: `log-po-${Date.now()}`, date: nextDate, type: 'system' as const, message: logMsg },
        ...state.logs,
      ].slice(0, 200),
      toast: {
        message: scoutAdv.combineJustUnlocked
          ? `${logMsg} · 📏 시카고 드래프트 컴바인 측정치 공개!`
          : logMsg,
        tone: 'success',
      },
      ...wireNotice(alarm, nextDate),
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  startDraftLottery: async () => {
    const state = get();
    const draftYear = state.seasonStartYear + 1;
    if (state.offseason || state.playoffs?.stage !== 'complete' || !state.userTeamId || !state.scouting) return;
    const date = state.currentDate > draftDay(state.scouting) ? state.currentDate : draftDay(state.scouting);
    const alarm = wireAlarm(state);
    const stop = beforePostseasonTarget(state, date, alarm);
    if (stop) {
      set(stop);
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return;
    }
    const adv = advanceScoutingByDate(state.scouting, state.upcomingDraftClass, date, 'complete', state, true);
    const ordered = orderByPublicRank(eligibleClass(adv.scouting!,state.upcomingDraftClass), adv.scouting!.reports);
    const teams = structuredClone(advanceRights(state.teams, draftYear, adv.scouting?.world));
    for(const t of teams)reconcilePacts(t,date,true);
    const off = runDraftLottery(teams, draftYear, ordered, state.playoffs);
    const rounds:Record<string,number>={};
    for(const series of state.playoffs.series)for(const id of [series.lowSeedId,series.highSeedId])rounds[id]=Math.max(rounds[id]??0,series.round);
    closeFinance(teams,state.seasonStartYear,state.cba,rounds,{[state.userTeamId]:ownerLine(state.frontOffice?.ownerArchetype,state.cba)});
    closeLedger(teams,draftYear,off.pickSlots,state.cba,state.playoffs.apronAtClose);

    if (state.userTeamId && off.pickSlots[0]?.ownerTeamId === state.userTeamId) {
      off.activeTradeOffers = generateAiTradeDownOffers({
        teams,
        userTeamId: state.userTeamId,
        offseason: off,
        cba: state.cba,
        seasonStartYear: state.seasonStartYear,
      });
    }

    const slot1 = off.pickSlots[0];
    const top1 = state.teams.find((t) => t.id === slot1.ownerTeamId)?.name ?? slot1.ownerTeamId;
    const userPicks = off.pickSlots
      .filter((s) => s.ownerTeamId === state.userTeamId)
      .map((s) => `${s.round}R #${s.pickNumber}`);
    const log: ActivityLog = {
      id: `log-lotto-${Date.now()}`,
      date,
      type: 'system',
      message: `[${draftYear} 로터리 결과] 전체 1순위: ${top1}${slot1.viaNote ? ` (${slot1.viaNote})` : ''}! 내 보유 픽: ${userPicks.join(', ') || '없음 (트레이드 업 가능)'}`,
    };
    // 시즌 종료 직전 방출되었거나 바이아웃 팀을 찾지 못한 선수도 다음 FA 시장으로 이어진다.
    const freeAgents=[...state.freeAgents];
    const pending = pendingPros(state.deadlineMarket).map(v => v.player);
    for(const p of pending){
      if(teams.some(t=>t.players.some(v=>v.id===p.id))||freeAgents.some(f=>f.careerId===p.id))continue;
      freeAgents.push({...releasedPlayer(p,teams[0],draftYear,state.cba),note:'시즌 종료 · 잔여 웨이버 및 바이아웃'});
    }
    set({
      teams,freeAgents,
      currentDate:date,
      gamePhase:'드래프트',
      offseason: off,
      scouting:adv.scouting,
      inbox:[...adv.inboxMessages,...state.inbox].slice(0,80),
      logs: [log,...adv.logs, ...state.logs].slice(0, 200),
      toast: {
        message: `${draftYear} 로터리 1순위: ${top1}! (총 ${off.pickSlots.length}픽 · 내 보유 픽 ${userPicks.length}장)`,
        tone: 'success',
      },
      ...wireNotice(alarm, date),
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  signDraftRight: async(id,waiveIds)=>{
    const state=get();
    const off=state.offseason;
    if(!off || state.freeAgency || (off.summer&&!['invites','options'].includes(off.summer.phase)) || !['draft','udfa_tw','ready_next_season'].includes(off.stage))return;
    const teams=structuredClone(state.teams);
    const mine=teams.find(t=>t.id===state.userTeamId);
    const right=mine?.draftRights?.find(r=>r.prospect.id===id);
    if(!mine || !right || !canJoin(right,off.draftYear))return;
    const cuts=makeDraftSpace(mine,false,off.draftYear,state.cba,waiveIds);
    if(!cuts)return;
    const picks = off.stage==='draft' ? pendingPicks(off,mine.id) : [];
    const rookie=bringOver(mine,id,off.draftYear,state.cba,[],picks);
    if(!rookie) {
      set({toast:{message:'합류를 보류했습니다. 이월 하드캡과 남은 지명에 필요한 급여를 확인하세요.',tone:'error'}});
      return;
    }
    const message=rookie.name+' · 해외 지명권 행사, '+rookie.contract+' 계약'+(cuts.length?' · '+cuts.map(v=>v.name).join(', ')+' 방출':'');
    const offseason=off.summer?.arrivalOrder?.includes(id) ?
      {...off,summer:{...off.summer,arrivalOrder:off.summer.arrivalOrder.filter(key=>key!==id)}}:off;
    set({teams,offseason,freeAgents:[...cuts,...state.freeAgents],
      userTradeBlockIds:state.userTradeBlockIds.filter(v=>mine.players.some(p=>p.id===v)),
      logs:[{id:'join-'+rookie.id,type:'signing' as const,date:state.currentDate,message},...state.logs].slice(0,200),
      toast:{message,tone:'success'}});
    await get().saveToSlot(0,'자동 저장 (AUTO)');
  },

  draftProspectForUser: async (prospectId,contractType,waiveId) =>
    get().advanceDraft({prospectId,contractType,waiveId}),
  simToNextUserDraftPick: async () => get().advanceDraft('untilUser'),
  simCurrentRound: async () => get().advanceDraft('round'),
  simRestOfDraft: async () => get().advanceDraft('remaining'),

  advanceDraft: async (action) => {
    const state=get();
    if (!state.offseason || !state.userTeamId) return;
    const result=runPicks(state,state.offseason,action);
    if (!result) {
      set({toast:{message:'지명 순서, 남은 후보와 계약 슬롯을 확인하세요.',tone:'error'}});
      return;
    }
    const { teams, offseason, released } = result;
    const logs: ActivityLog[] = result.logs.map((message, i) => ({
      id: 'dp-' + offseason.draftYear + '-' + (state.offseason!.currentPickIdx + i),
      date: state.currentDate,
      type: 'signing',
      message,
    }));
    const mine = teams.find((t) => t.id === state.userTeamId)!;
    const block = state.userTradeBlockIds.filter((id) => mine.players.some((p) => p.id === id));
    const done = offseason.stage === 'udfa_tw';
    if(done)offseason.summer=newSummer(offseason,state.userTeamId);
    const msg = done
      ? '드래프트 완료 · 미지명 선수 24시간 초청 경쟁이 시작됐습니다.'
      : result.logs.length === 1
        ? result.logs[0]
        : result.logs.length + '명 지명 완료 · 다음 순서 #' + (offseason.currentPickIdx + 1);
    const incoming: InboxMessage[] = [];
    if (done) {
      const first = offseason.selections.filter((p) => p.round === 1);
      const surprises = first.filter((p) => Math.abs((p.publicRank ?? p.prospect.rank) - p.pickNumber) >= 3);
      incoming.push({
        id: 'draft-review-' + offseason.draftYear,
        category: 'scouting',
        date: state.currentDate,
        senderName: '수석 스카우트',
        senderRole: '스카우팅팀',
        subject: offseason.draftYear + ' 드래프트 결산',
        body:
          '공개 순위와 실제 지명이 세 자리 이상 차이 난 1라운드 선수는 ' +
          surprises.length +
          '명입니다.\n' +
          offseason.selections
            .filter((p) => p.teamId === mine.id)
            .map((p) => '#' + p.pickNumber + ' ' + p.prospect.name + ' · ' + p.reason)
            .join('\n'),
        read: false,
        requiresAction: false,
        quickLinkTab: 'draft',
        quickLinkLabel: '지명 결과 보기',
      });
    }
    set({
      teams,
      offseason,
      userTradeBlockIds: block,
      freeAgents: [...released, ...state.freeAgents],
      inbox: [...incoming, ...state.inbox].slice(0, 80),
      logs: [...logs.reverse(), ...state.logs].slice(0, 200),
      toast: { message: msg, tone: 'success' },
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  executeDraftNightTrade: async (proposal) => {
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

  summerAction: async(cmd)=>{
    const state=get();
    const off=state.offseason, user=state.userTeamId;
    if(!user||!off||!['udfa_tw','ready_next_season','free_agency'].includes(off.stage))return;
    if(state.liveMatch && !(cmd.type==='round' && cmd.live===state.liveMatch))return;
    if(state.freeAgency && (cmd.type!=='roster'||!off.summer))return;
    try{
      if(cmd.type==='live'){
        if(off.summer?.phase!=='games')return;
        set({liveMatch:openSummerGame(off.summer,state.teams)});
      }else{
        const {retired,growth,...changes}=runSummer({...state,userTeamId:user,offseason:off},cmd);
        const s=changes.offseason.summer!;
        const hof=retired?inductRetiredToHallOfFame(state.careerStats,retired,state.season,new Set(state.hallOfFame.map(h=>h.playerId))):null;
        const inbox=hof?.newInductees.length?[{
          id:'hof-'+s.year,category:'media' as const,date:s.year+'-06-30',senderName:'명예의 전당',senderRole:'헌액 위원회',
          subject:'명예의 전당 헌액',body:hof.newInductees.map(v=>v.name).join(', '),read:false,requiresAction:false,
          quickLinkTab:'archive' as const,quickLinkLabel:'헌액 기록',
        },...state.inbox]:state.inbox;
        const gamePhase={invites:'미지명 초청',options:'팀 옵션 심사',games:'서머리그',priority:'우선 협상',complete:'FA 준비'}[s.phase];
        const message=s.phase==='games'?s.round+'차전까지 진행 · 다음 경기 준비':s.phase==='priority'?'우선 협상 '+(48-s.hours)+'시간 남음':s.phase==='complete'?'서머리그 결산 · 우선 협상 종료':s.phase==='invites'?'초청 마감까지 '+(24-s.market.hour)+'시간':'팀 옵션을 결정하세요.';
        const record=cmd.type==='roster'||s.phase!==off.summer?.phase||s.round!==off.summer?.round;
        const owned=changes.teams.find(t=>t.id===user)!;
        const market = state.freeAgency
          ? settleCampExceptions([owned], changes.cba, changes.freeAgents, state.freeAgency)
          : null;
        const conflict = reservedIssue([owned], changes.freeAgents, market, changes.cba);
        if (conflict) throw new Error(conflict);
        set({...changes,liveMatch:null,freeAgency:market,
          currentDate:retired?s.year+'-06-30':state.currentDate,gamePhase:state.freeAgency?state.gamePhase:gamePhase,
          seasonHistory:retired?state.seasonHistory.map(v=>v.season===state.season?{...v,retirements:retired,growth}:v):state.seasonHistory,
          careerStats:hof?.careerStats??state.careerStats,hallOfFame:hof?[...hof.newInductees,...state.hallOfFame]:state.hallOfFame,
          inbox, userTradeBlockIds:state.userTradeBlockIds.filter(id=>owned.players.some(v=>v.id===id)),
          logs:record?[{id:'summer-'+s.year+'-'+s.phase+'-'+Date.now(),date:state.currentDate,type:'system' as const,message:cmd.type==='roster'?'서머리그 선수단 결정 · '+(s.squads[user]?.find(m=>m.player.id===cmd.id)?.player.name??''):message},...state.logs].slice(0,200):state.logs,
          toast:record?{message:cmd.type==='roster'?'선수단 결정을 반영했습니다.':message,tone:'success'}:null});
      }
      await get().saveToSlot(0,'자동 저장 (AUTO)');
    }catch(error){set({toast:{tone:'error',message:error instanceof Error?error.message:'대회 진행을 확인하십시오.'}})}
  },

  enterFreeAgencyPhase: async () => {
    const state = get();
    if (state.freeAgency) {
      set({ activeTab: 'fa' });
      return;
    }

    if(state.offseason?.summer?.phase!=='complete'||state.offseason.stage!=='ready_next_season')return;
    const nextStartYear=state.offseason.draftYear;
    const nextSeasonLabel=nextStartYear+'-'+String(nextStartYear+1).slice(-2);
    const faInit=createInitialFreeAgencyState({
      teams:state.teams,freeAgents:state.freeAgents,userTeamId:state.userTeamId,offseasonYear:nextStartYear,cba:state.cba,
    });
    const openLog: ActivityLog = {
      id: `log-fa-open-${Date.now()}`,
      date: `${nextStartYear}-07-01`,
      type: 'system',
      message: `🔥 ${nextStartYear} 7월 1일 NBA FA 시장(모라토리엄) 개막! (신규 만료 FA 합류 · 총 ${faInit.freeAgents.length}명 · 캡 +7%)`,
    };

    set({
      season: nextSeasonLabel,
      seasonStartYear: nextStartYear,
      currentDate: `${nextStartYear}-07-01`,
      gamePhase: '오프시즌 FA',
      cba: state.cba,
      teams: faInit.teams,
      freeAgents: faInit.freeAgents,
      freeAgency: faInit.freeAgency,
      offseason: state.offseason ? { ...state.offseason, stage: 'free_agency' } : null,
      inbox: [...faInit.inboxMessages, ...state.inbox].slice(0, 80),
      logs: [openLog, ...faInit.logs, ...state.logs].slice(0, 200),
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
    const alarm = wireAlarm(state);

    const prevUserRfaIds = new Set(
      faState.offers
        .filter((o) => {
          const fa = freeAgents.find((f) => f.id === o.faId);
          return o.status === 'offer_sheet_rfa' && fa?.prevTeamId === state.userTeamId;
        })
        .map((o) => o.id)
    );

    for (let i = 0; i < days; i++) {
      if (!canAdvanceMarket(faState)) break;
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
      const urgent = incomingSheet(faState, freeAgents, state.userTeamId);
      if (newUserRfa || urgent?.rfaMatchDeadline === faState.currentDate) {
        urgentRfaHit = true;
        break;
      }
      if (alarm?.date === faState.currentDate) break;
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
          ? `자팀 RFA 매칭 결정 · ${incomingSheet(faState, freeAgents, state.userTeamId)?.rfaMatchDeadline} 23:59 ET 마감`
          : lifted
            ? `🎉 7월 6일 모라토리엄 해제! 구두 합의 계약이 공식 발효되었습니다.`
            : faState.currentDate >= faState.closingDate
              ? canAdvanceMarket(faState) ? '남은 오퍼시트의 매칭을 진행 중입니다.' : '7월 FA 시장을 마쳤습니다. 새 시즌을 시작할 수 있습니다.'
              : `FA 시장 ${faState.currentDate} 진행 완료`,
        tone: urgentRfaHit ? 'error' : lifted ? 'success' : 'info',
      },
      // 같은 날 매칭 기한이 있는 오퍼시트가 오면 FA 결정을 우선하고 회신은 뉴스에 남긴다.
      ...(!urgentRfaHit && wireNotice(alarm, faState.currentDate)),
    });
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  advanceFaToMoratoriumLift: async () => {
    const state = get();
    if (!state.freeAgency || !state.freeAgency.isMoratorium) return;
    const { currentDate, moratoriumEndDate } = state.freeAgency;
    const days = (Date.parse(moratoriumEndDate) - Date.parse(currentDate)) / 86400000;
    if (days > 0) await get().advanceFaDays(days);
  },

  submitFaOffer: async (input) => {
    const state = get();
    if (!state.userTeamId) return false;
    const userTeam = state.teams.find((t) => t.id === state.userTeamId);
    const fa = state.freeAgents.find((f) => f.id === input.faId);
    if (!userTeam || !fa) return false;

    if(state.offseason&&!state.freeAgency){set({toast:{message:'서머리그 우선 협상 종료 후 7월 1일 FA가 열립니다.',tone:'info'}});return false}
    const usage = state.freeAgency?.teamExceptions[userTeam.id] ?? userTeam.finance?.usage??createEmptyExceptionUsage();
    const valCheck = validateDirectOffer({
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
    },state.freeAgency);
    if (!valCheck.valid) {
      set({ toast: { message: valCheck.reasons[0] ?? 'CBA 규정 위반으로 제안할 수 없습니다.', tone: 'error' } });
      return false;
    }

    const sheet=computeTeamCapSheet(userTeam,state.freeAgents,state.cba,usage);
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
    };

    // Regular Season (non-July FA) immediate signing when player accepts
    if (!state.freeAgency) {
      if (interest.verdict !== 'accept_ready' && input.exceptionUsed !== 'two_way') {
        set({wire:receiveCounter(state,fa,interest,offerObj.id),toast: { message: interest.agentComment, tone: 'error' } });
        await get().saveToSlot(0,'자동 저장 (AUTO)');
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
      if(fin.rejected){set({toast:{message:fin.rejected,tone:'error'}});return false}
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
      },[fin.signing]);
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return true;
    }

    // July Offseason Free Agency
    const nextFaState = structuredClone(state.freeAgency);
    // Replace any previous pending offer by user for same FA
    nextFaState.offers = nextFaState.offers.filter(
      (o) => !(o.faId === fa.id && o.teamId === userTeam.id && o.status === 'pending')
    );

    if (interest.verdict !== 'accept_ready') {
      nextFaState.offers.push({ ...offerObj, awaitingRevision: true });
      set({
        freeAgency: nextFaState,
        wire:publishWire(state,{...state,freeAgency:nextFaState,wire:receiveCounter(state,fa,interest,offerObj.id)}),
        toast: { message: interest.agentComment, tone: 'info' },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return false;
    }

    // Player accepted! Check opposing RFA vs Moratorium vs Immediate Official Signing
    if (isOutsideRfa(fa, userTeam.id)) {
      const stamp = rfaClock(nextFaState, input.received);
      const deadline = stamp.rfaMatchDeadline;
      nextFaState.offers = nextFaState.offers.filter((o) => o.faId !== fa.id);
      nextFaState.offers.push({
        ...offerObj,
        status: 'offer_sheet_rfa',
        ...stamp,
      });
      const log: ActivityLog = {
        id: `log-os-${Date.now()}`,
        date: nextFaState.currentDate,
        type: 'system',
        message: `[RFA 오퍼시트 서명] ${fa.name} → ${userTeam.abbr} (${input.years}년 ${formatMillions(totalValue)}) · ${fa.prevTeamId} 매칭 마감 ${deadline} 23:59 ET`,
      };
      set({
        freeAgency: nextFaState,
        logs: [log, ...state.logs].slice(0, 200),
        toast: {
          message: `📝 ${fa.name} RFA 오퍼시트 서명 완료! ${fa.prevTeamId} 매칭 마감 ${deadline} 23:59 ET`,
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
    if(fin.rejected){set({toast:{message:fin.rejected,tone:'error'}});return false}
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

  submitSignAndTrade: async (proposal) => {
    const state = get();
    if (!state.freeAgency || !state.userTeamId) return false;

    if (state.userTeamId !== proposal.receivingTeamId || state.currentDate !== state.freeAgency.currentDate) {
      set({toast:{message:'현재 소속 구단이나 FA 진행일이 달라졌습니다. 제안 조건을 다시 확인하세요.', tone:'error'}});
      return false;
    }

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

    const ai = evaluateSignAndTradeAI({
      teams: state.teams,
      freeAgents: state.freeAgents,
      freeAgency: state.freeAgency,
      proposal,
      cba: state.cba,
      seasonStartYear: state.seasonStartYear,
    });
    if (!ai.playerAccepted || !ai.originAccepted) {
      const player = state.freeAgents.find(f => f.id === proposal.faId)!;
      set({
        wire: receiveSignTradeReply(state, player, proposal, ai),
        toast: { message: ai.playerAccepted ? ai.originComment : ai.playerComment, tone: 'error' },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return false;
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
    if(state.freeAgency?.offers.some(o=>o.faId===faId&&(o.status==='offer_sheet_rfa'||o.status==='verbal_agreed'))){
      set({toast:{message:'구두 합의 또는 매칭이 진행 중인 선수의 권리는 변경할 수 없습니다.',tone:'error'}});return;
    }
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
    if(state.freeAgency?.offers.some(o=>o.faId===faId&&(o.status==='offer_sheet_rfa'||o.status==='verbal_agreed'))){
      set({toast:{message:'구두 합의 또는 매칭이 진행 중인 선수의 권리는 변경할 수 없습니다.',tone:'error'}});return;
    }
    const target = state.freeAgents.find((f) => f.id === faId && f.prevTeamId === state.userTeamId);
    if (!target) return;
    const nextFAs = toggleRfaQualifyingOffer(state.freeAgents, state.userTeamId, faId);
    const updated = nextFAs.find((f) => f.id === faId);
    const club = state.teams.find(t=>t.id===state.userTeamId);
    if(!club || !updated) return;
    const limit=club.hardCap==='1st'?state.cba.firstApron:club.hardCap==='2nd'?state.cba.secondApron:Infinity;
    const amount=apronPay(club)+outstandingQo(club,nextFAs);
    if(updated.qoExtended && amount>limit){
      set({toast:{message:'퀄리파잉 오퍼를 더하면 에이프런 하드캡을 초과합니다.',tone:'error'}});
      return;
    }
    const nextClub={...club};
    convertMle(nextClub,state.cba,amount);
    const market = nextClub.finance !== club.finance && state.freeAgency && nextClub.finance?.usage
      ? { ...state.freeAgency, teamExceptions: { ...state.freeAgency.teamExceptions, [club.id]: nextClub.finance.usage } }
      : state.freeAgency;
    const conflict = updated.qoExtended && reservedIssue([nextClub], nextFAs, market, state.cba);
    if (conflict) {
      set({ toast: { message: conflict, tone: 'error' } });
      return;
    }
    set({
      ...(market !== state.freeAgency ? {
        teams: state.teams.map(t=>t.id === club.id ? nextClub : t),
        freeAgency: market,
      } : {}),
      freeAgents: nextFAs,
      toast: {
        message: updated?.qoExtended
          ? `${target.name}에게 퀄리파잉 오퍼(QO)를 부여해 RFA 매칭 권한을 확보했습니다.`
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
    if (!fa || !userTeam || fa.prevTeamId !== userTeam.id || offer.teamId === userTeam.id ||
        (offer.rfaMatchDeadline && offer.rfaMatchDeadline < state.freeAgency.currentDate)) return;

    const approved = match ? matchPreview(userTeam, fa, offer, state.freeAgents, state.cba, state.freeAgency) : offer;
    if (!approved) {
      set({ toast: { message: '매칭 가능한 권리·급여 여유 또는 명단 자리가 없습니다.', tone: 'error' } });
      return;
    }
    if (state.freeAgency.isMoratorium) {
      const pending: FaContractOffer = { ...approved, status: 'verbal_agreed' };
      const message = `${fa.name} 매칭 ${match ? '결정' : '포기'} · ${pending.teamAbbr} 계약은 7월 6일 발효 예정`;
      const log: ActivityLog = {
        id: 'rfa-decided-' + offer.id, date: state.freeAgency.currentDate, type: 'system', message
      };
      set({
        freeAgency: {
          ...state.freeAgency,
          offers: [...state.freeAgency.offers.filter(o => o.faId !== fa.id), pending],
        },
        logs: [log, ...state.logs].slice(0, 200),
        toast: { message, tone: 'info' },
      });
      await get().saveToSlot(0, '자동 저장 (AUTO)');
      return;
    }
    const finalOffer: FaContractOffer = { ...approved, status: match ? 'matched' : 'signed' };

    const fin = finalizeFaSigningOnState({
      teams: state.teams,
      freeAgents: state.freeAgents,
      freeAgency: state.freeAgency,
      offer: finalOffer,
      cba: state.cba,
      date: state.freeAgency.currentDate,
      wasRfaMatch: match,
    });

    if(fin.rejected){set({toast:{message:fin.rejected,tone:'error'}});return}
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

  finishFreeAgencyAndStartSeason: async (delegate=false) => {
    const state = get();
    if(!state.freeAgency||!state.userTeamId)return;
    let teams = structuredClone(state.teams);
    let freeAgents = [...state.freeAgents];
    const summer=state.offseason?.summer?structuredClone(state.offseason.summer):null;
    if(!delegate && summer?.camp[state.userTeamId]?.length){
      set({activeTab:'draft',toast:{message:'남은 캠프 계약의 전환 또는 방출을 먼저 결정하세요.',tone:'error'}});return;
    }
    let faState = state.freeAgency;

    // 신규 매칭 통보와 이미 받은 문서는 직접 결정할 기회를 남긴다.
    if (!delegate && incomingSheet(faState, freeAgents, state.userTeamId)) {
      set({ activeTab: 'fa', toast: { message: '먼저 자팀 RFA 오퍼시트의 매칭 여부를 선택하세요.', tone: 'error' } });
      return;
    }
    const marketLogs: ActivityLog[] = [];
    const marketInbox: InboxMessage[] = [];
    const alarm = wireAlarm(state);
    for (let i = 0; i < 35 && canAdvanceMarket(faState); i++) {
      const day = advanceFreeAgencyDay({
        teams, freeAgents, freeAgency: faState, userTeamId: delegate ? null : state.userTeamId, cba: state.cba,
      });
      teams = day.teams;
      freeAgents = day.freeAgents;
      faState = day.freeAgency;
      marketLogs.unshift(...day.logs);
      marketInbox.unshift(...day.inboxMessages);
      const sheet = !delegate && incomingSheet(faState, freeAgents, state.userTeamId);
      if (sheet || alarm?.date === faState.currentDate || (i === 34 && canAdvanceMarket(faState))) {
        set({
          teams, freeAgents, freeAgency: faState, currentDate: faState.currentDate,
          logs: [...marketLogs, ...state.logs].slice(0, 200),
          inbox: [...marketInbox, ...state.inbox].slice(0, 80),
          ...(sheet ? {
            activeTab: 'fa' as const,
            toast: { message: `자팀 RFA 오퍼시트 도착 · ${sheet.rfaMatchDeadline} 23:59 ET 마감`, tone: 'error' as const },
          } : wireNotice(alarm, faState.currentDate)),
        });
        await get().saveToSlot(0, '자동 저장 (AUTO)');
        return;
      }
    }

    if(summer)closeCamp(summer,teams,state.cba,freeAgents,delegate?null:state.userTeamId);
    const mine=teams.find(t=>t.id===state.userTeamId)!;
    if(!delegate&&slots(mine).standard<14){
      set({activeTab:'fa',toast:{message:'정규 계약 14명 필요 · 직접 계약하거나 부족한 자리 충원을 위임하세요.',tone:'error'}});return;
    }
    const filled = fillUnderstaffedAiRosters(
      teams,
      freeAgents,
      state.cba,
      delegate?null:state.userTeamId,
      state.seasonStartYear
    );
    const nextStartYear = state.seasonStartYear;
    const nextSeasonLabel = `${nextStartYear}-${String(nextStartYear + 1).slice(2)}`;

    const schedBundle = generateSeasonScheduleBundle(filled.teams, nextStartYear * 100 + 7, nextStartYear);
    const nextCup = createInitialNbaCupState(nextSeasonLabel, schedBundle.cupGroups, nextStartYear);
    const generated=nextWorldClass(state.scouting,nextStartYear+1,state.upcomingDraftClass[0]?.classSeed ?? 'legacy');
    const {teams:afterRights,prospects:nextDraftClass,expired}=releaseExpiredRights(filled.teams,generated,nextStartYear,state.userTeamId);
    filled.teams=afterRights;
    const startDate = `${nextStartYear}-10-01`;
    const nextScouting=startWorld(createInitialScoutingState(nextDraftClass, nextStartYear + 1, state.scouting, state.offseason),nextDraftClass,state.scouting,undefined,filled.teams);
    const nextUserTeam = filled.teams.find((t) => t.id === state.userTeamId);
    const newSeasonInbox = nextUserTeam
      ? createInitialOnboardingInbox(nextUserTeam, state.cba, startDate, nextSeasonLabel)
      : [];
    if (expired.length)
      newSeasonInbox.unshift({
        id: 'rights-expired-' + nextStartYear,
        category: 'scouting',
        date: startDate,
        senderName: '스카우팅팀',
        senderRole: '해외 담당',
        subject: '해외 지명권 만료 · 재진입',
        body: expired.join(', ') + ' 선수의 권리가 만료되어 다음 드래프트에 다시 참가합니다.',
        read: false,
        requiresAction: false,
        quickLinkTab: 'draft',
        quickLinkLabel: '선수 보드',
      });

    const log: ActivityLog = {
      id: `log-camp-${Date.now()}`,
      date: startDate,
      type: 'system',
      message: `🎉 ${nextSeasonLabel} 트레이닝 캠프 개막! (7월 FA 총 ${faState?.completedSignings.length ?? 0}건 계약 완료)`,
    };

    const nextFrontOfficeCamp = nextUserTeam
      ? createInitialFrontOfficeState(nextUserTeam, filled.teams, state.cba, startDate, state.frontOffice)
      : state.frontOffice;
    if(nextFrontOfficeCamp&&nextUserTeam){
      const impact=fiscalTrust(nextUserTeam,nextStartYear-1);
      nextFrontOfficeCamp.gmTrust=Math.max(0,Math.min(100,nextFrontOfficeCamp.gmTrust+impact));
    }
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
      lastSummer:summer,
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
      upcomingDraftClass: nextDraftClass.map(p=>nextScouting.world!.members[p.id].player),
      activeEvent: null,
      userTradeBlockIds: [],
      counterOfferDraft: null,
      scouting: reviewClasses(nextScouting,
        nextStartYear,campTeams,state.careerStats,state.userTeamId),
      currentAwards: null,
      frontOffice: nextFrontOfficeCamp,
      lockerRoom: nextLockerRoomCamp,
      development: nextDevelopmentCamp,
      deadlineMarket: nextDeadlineCamp,
      inbox: [...newSeasonInbox, ...state.inbox].slice(0, 80),
      selectedMessageId: newSeasonInbox[0]?.id ?? null,
      prepReviewed: false,
      activeTab: 'home',
      logs: [log, ...marketLogs, ...state.logs].slice(0, 200),
      toast: { message: `${nextSeasonLabel} 트레이닝 캠프가 시작되었습니다!`, tone: 'success' },
    },faState.completedSignings);
    await get().saveToSlot(0, '자동 저장 (AUTO)');
  },

  startNextSeason: async () => {
    if(!get().freeAgency){
      if(get().offseason?.summer?.phase!=='complete')await get().summerAction({type:'all'});
      if(get().offseason?.summer?.phase!=='complete')return;
      await get().enterFreeAgencyPhase();
    }
    await get().finishFreeAgencyAndStartSeason(true);
  },

  saveToSlot: async (slotId, saveName) => {
    const snap = buildSnapshot(get(), slotId, saveName);
    if (!snap) return;
    try {
      await saveSnapshot(snap);
      set({
        saveMetas: replaceSlot(get().saveMetas, slotId, snap.meta),
        ...(slotId !== 0 ? { toast: { message: `슬롯 ${slotId}에 저장 완료`, tone: 'success' } } : {}),
      });
    } catch {
      set({ toast: { message: '저장 실패 — 브라우저 저장 공간을 확인하세요.', tone: 'error' } });
    }
  },

  loadFromSlot: async (slotId) => {
    try {
      // 체험판은 검증된 내장 백업을 읽는다. 불러오기만으로 기존 슬롯에 쓰지 않는다.
      const scene = typeof slotId === 'number' ? undefined : slotId;
      const snap = typeof slotId === 'number' ? await loadSnapshot(slotId) : slotId.snapshot;
      if (!snap) {
        set({ toast: { message: '해당 슬롯에 저장된 데이터가 없습니다.', tone: 'error' } });
        return;
      }
      const teams = snap.state.teams.map((t) => ({
        ...t,
        // Older MIN/PHX opening saves mistook the payroll tier for the hard cap.
        hardCap: snap.state.season.startsWith('2026') && !snap.state.offseason &&
          (t.id === 'MIN' || t.id === 'PHX') && t.hardCap === '1st' &&
          t.payroll > initialData.cba.firstApron && t.statusNote?.includes('Hard Capped: 2nd')
          ? '2nd' as const : t.hardCap,
        players: t.players.map((original) => {
          const p = snap.state.season.startsWith('2026')
            ? openingHealth(original, (t.wins ?? 0) + (t.losses ?? 0))
            : original;
          return preparePlayer(p.isTwoWay ? {
            ...p, twoWayGames: p.twoWayGames ?? snap.state.playerStats?.[p.id]?.gp ?? 0,
          } : p);
        }),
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
      // 원장이 없던 이전 저장에서는 14팀 추첨 방식을 유지한다. 이미 원장이 있다면 저장한 판본을 보존한다.
      seedLedger(teams,snap.state.offseason?snap.state.offseason.draftYear+1:yr+1,true,11);
      const draft=restoreDraft(snap.state,initialData);
      // 저장된 스카우팅 기록을 그대로 복원한 다음 남은 일정만 추가한다.
      if(!draft.scouting.world)startWorld(draft.scouting,draft.upcomingDraftClass,null,snap.state.currentDate,teams);
      const userTeam = teams.find((t) => t.id === snap.state.userTeamId);
      const restoredInbox =
        snap.state.inbox && snap.state.inbox.length > 0
          ? snap.state.inbox
          : userTeam
            ? createInitialOnboardingInbox(userTeam, draft.cba, snap.state.currentDate, snap.state.season)
            : [];

      const restoredSchedule = snap.state.schedule?.length
        ? snap.state.schedule
        : generateSeasonSchedule(teams, yr * 100 + 7, yr);
      const restoredCup =
        snap.state.nbaCup ?? reconstructNbaCupFromSchedule(snap.state.season, teams, restoredSchedule, yr);
      const staffTeams = teams.map((t) => ensureTeamLockerProfile(ensureTeamStaff(t)));
      restoreAssignments(staffTeams, snap.state.currentDate);
      const restoredMarket = settleCampExceptions(
        staffTeams, draft.cba, snap.state.freeAgents ?? [], snap.state.freeAgency ?? null
      );
      const restoredUserTeam = staffTeams.find((t) => t.id === snap.state.userTeamId);
      const restoredFrontOffice =
        snap.state.frontOffice ??
        (restoredUserTeam
          ? createInitialFrontOfficeState(restoredUserTeam, staffTeams, draft.cba, snap.state.currentDate)
          : null);
      const restoredJobs=snap.state.jobs??(restoredFrontOffice
        ? createEmployment(staffTeams,snap.state.userTeamId,restoredFrontOffice,snap.state.currentDate,draft.upcomingDraftClass[0]?.classSeed??'legacy')
        : null);
      const idle=inactive({jobs:restoredJobs});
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
        playoffs: snap.state.playoffs ? {
          ...snap.state.playoffs,
          seed: snap.state.playoffs.seed ?? postseasonSeed(restoredJobs?.seed ?? snap.meta.timestamp,yr+1),
        } : null,
        lastSummer:snap.state.lastSummer??null,
        liveMatch:snap.state.summerLive??null,
        offseason: snap.state.offseason
          ? {
              ...snap.state.offseason,
              summer:snap.state.offseason.summer??(!snap.state.freeAgency&&['udfa_tw','ready_next_season'].includes(snap.state.offseason.stage)?newSummer(snap.state.offseason,snap.state.userTeamId):undefined),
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
            }
          : null,
        freeAgency: restoredMarket,
        activeEvent: null,
        inbox: idle?[]:restoredInbox,
        selectedMessageId: idle?null:restoredInbox[0]?.id ?? null,
        prepReviewed: snap.state.prepReviewed ?? false,
        leagueTrades: recoverSigners(restoredJobs,snap.state.leagueTrades ?? []),
        wire:snap.state.wire??emptyWire(snap.state.currentDate),
        newsArrival: undefined,
        selectedNews: scene?.panel==='question'
          ? snap.state.wire?.cards.find(c=>c.question&&c.deadline&&c.deadline>=snap.state.currentDate&&!snap.state.wire?.handled.includes(c.id))?.id ?? null
          : scene?.panel==='correction' ? snap.state.wire?.cards.find(c=>c.kind==='correction')?.id ?? null : null,
        userTradeBlockIds: snap.state.userTradeBlockIds ?? [],
        counterOfferDraft: null,
        ...draft,
        currentAwards: snap.state.currentAwards ?? null,
        seasonHistory: snap.state.seasonHistory ?? [],
        careerStats: snap.state.careerStats ?? {},
        hallOfFame: snap.state.hallOfFame ?? [],
        jobs:restoredJobs,
        frontOffice:idle?null:restoredJobs&&restoredUserTeam&&restoredFrontOffice?publicFront(restoredJobs,restoredUserTeam,restoredFrontOffice):restoredFrontOffice,
        lockerRoom: idle?null:restoredLockerRoom,
        development: idle?null:restoredDevelopment,
        deadlineMarket: restoredDeadlineMarket,
        openingPanel: idle ? undefined : scene?.panel,
        activeTab: idle?'office':scene?.tab ?? (snap.state.offseason?.summer&&!snap.state.freeAgency?'draft':'home'),
        selectedPlayerId: null,
        profilePlayerId: null,
        activeBoxScore: null,
        toast: { message: scene ? `체험 시작 · ${snap.meta.userTeamName} · ${snap.state.currentDate}` : `슬롯 ${slotId} 불러오기 완료 (${snap.meta.userTeamName})`, tone: 'success' },
      });
    } catch {
      set({ toast: { message: '불러오기 중 오류가 발생했습니다.', tone: 'error' } });
    }
  },

  deleteSlot: async (slotId) => {
    try {
      await deleteSnapshot(slotId);
      const metas = replaceSlot(get().saveMetas, slotId);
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
    let parsed: PersistedGameSnapshot;
    try {
      parsed = parseBackup(jsonText, slotId, initialData.teams);
    } catch {
      set({ toast: { message: '저장 날짜와 구단·선수 명단을 확인하세요. 기존 슬롯은 유지했습니다.', tone: 'error' } });
      return;
    }
    try {
      await saveSnapshot(parsed);
      const metas = replaceSlot(get().saveMetas, slotId, parsed.meta);
      set({ saveMetas: metas, toast: { message: `백업 파일을 슬롯 ${slotId}에 가져왔습니다.`, tone: 'success' } });
    } catch {
      set({ toast: { message: '가져오기 실패 — 브라우저 저장 공간을 확인하세요.', tone: 'error' } });
    }
  },
 };
 // 휴직 중에는 리그 진행과 개인 업무만 허용한다. 구단 조작은 내부 위임에만 사용한다.
 const personal=new Set(['careerMove','careerNext','refreshSaveMetas','loadFromSlot','saveToSlot','deleteSlot',
 'exportCurrentSave','importSaveJson','returnToTeamSelect','selectTeam','clearToast']);
 const exposed={...commands};
 for(const [key,fn] of Object.entries(commands)){
   if(typeof fn!=='function') continue;
   Object.defineProperty(exposed,key,{enumerable:true,configurable:true,writable:true,value:(...args:unknown[])=>{
     if(seasonClock.read()&&key!=='clearToast'&&key!=='refreshSaveMetas')return false;
     if(!personal.has(key)&&inactive(get()))return false;
     return fn(...args);
   }});
 }
 return exposed;
});
