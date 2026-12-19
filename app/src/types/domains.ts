/**
 * Pure domain state types shared across types/, core/, workers/, state/, and ui/.
 * Extracted from core engines so src/types/ has ZERO upward dependencies.
 */
import type {
  AgencyId,
  BadgeId,
  InboxMessage,
  MultiTeamTradeProposal,
  OwnerArchetype,
  PlayerSubRatings,
  Team,
  TeamBusinessState,
} from './game';

// ── Phase 37-C: D-Day 48시간 트레이드 데드라인 워룸 ──

export interface DeadlineRivalBid {
  id: string;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  teamColor: string;
  gmName: string;
  gmArchetypeLabel: string;
  valueScore: number; // 45..99
  round: number;
  assetsSummary: string;
  urgencyQuote: string;
  cbaLegal: boolean;
  proposal: MultiTeamTradeProposal;
  isLeader: boolean;
}

export interface DeadlineBiddingWar {
  id: string;
  targetPlayerId: string;
  targetPlayerName: string;
  targetPlayerPos: string;
  targetPlayerOvr: number;
  targetPlayerAge: number;
  targetPlayerSalary: number;
  status: 'active' | 'resolved' | 'expired';
  bids: DeadlineRivalBid[];
}

export interface DeadlineTickerItem {
  id: string;
  hoursMark: number; // e.g. 48, 42, 36, ..., 1
  timestampLabel: string; // e.g. "D-42h 00m"
  tag: 'BIDDING' | 'RUMOR' | 'BREAKING' | 'MARKET';
  text: string;
  urgent?: boolean;
}

export interface DeadlineCountdownState {
  active: boolean;
  hoursRemaining: number; // 48 -> 0
  marketTemperature: number; // 55..99
  marketHeatLabel: string;
  biddingWars: DeadlineBiddingWar[];
  tickerFeed: DeadlineTickerItem[];
  hotBuyers: string[];
  hotSellers: string[];
  createdDate: string;
  seasonStartYear?: number;
  autoTriggeredAtD2?: boolean;
  lastSyncedDate?: string;
}

// ── Phase 38-A: 리그 루머 보드 · 에이전트 백채널 · 탬퍼링 리스크 ──

export type RumorReliabilityTier = 'tier1_insider' | 'agent_leak' | 'speculation';
export type RumorCategory = 'trade_demand' | 'fa_whisper' | 'multi_team' | 'contract_tension';
export type BackchannelContactMode = 'agent_intel' | 'trade_whisper' | 'fa_pre_contact';

export interface LeagueRumorItem {
  id: string;
  date: string;
  category: RumorCategory;
  reliabilityScore: number; // 45..96
  reliabilityTier: RumorReliabilityTier;
  sourceName: string;
  headline: string;
  detail: string;
  targetPlayerId: string;
  targetPlayerName: string;
  targetPos: string;
  targetAge: number;
  targetOvr: number;
  targetSalary: number;
  targetTeamId: string;
  targetTeamAbbr: string;
  agencyId: AgencyId;
  interestedTeamAbbrs: string[];
  estimatedPackage: string;
  verifiedByBackchannel?: boolean;
  intelBonusPct?: number;
}

export interface BackchannelContactLog {
  id: string;
  date: string;
  agencyId: AgencyId;
  agencyName: string;
  targetPlayerId: string;
  targetPlayerName: string;
  targetTeamAbbr: string;
  mode: BackchannelContactMode;
  riskAdded: number;
  riskAfter: number;
  outcome: 'success' | 'tampering_fined' | 'tampering_pick_forfeited';
  summary: string;
  agreementBonusPct: number;
}

export interface TamperingSanctionRecord {
  id: string;
  date: string;
  severity: 'warning_fine' | 'pick_forfeiture';
  fineAmount: number;
  forfeitedPickLabel?: string;
  targetPlayerName: string;
  agencyName: string;
  reason: string;
}

export interface ActiveBackchannelTarget {
  playerId: string;
  playerName: string;
  targetTeamId: string;
  targetTeamAbbr: string;
  agencyId: AgencyId;
  bonusPct: number;
  expiresDate: string;
  note: string;
}

export interface RumorBackchannelState {
  rumors: LeagueRumorItem[];
  tamperingRiskScore: number; // 0..100
  monitoringLevel: 'low' | 'elevated' | 'high' | 'investigation';
  activeBackchannelTargets: Record<string, ActiveBackchannelTarget>;
  contactLogs: BackchannelContactLog[];
  sanctions: TamperingSanctionRecord[];
  totalFinesPaid: number;
  forfeitedPicksCount: number;
  lastRefreshDate: string;
}

export interface BackchannelContactResult {
  state: RumorBackchannelState;
  updatedTeams: Team[];
  updatedBusiness: TeamBusinessState | null;
  outcome: BackchannelContactLog['outcome'];
  sanction: TamperingSanctionRecord | null;
  inboxMessage: InboxMessage | null;
  logMessage: string;
  toastMessage: string;
  toastTone: 'success' | 'info' | 'error';
}

// ── Phase 38-B: 트레이닝 캠프 2K 스킬·뱃지 워크아웃 랩 & 멘토링 케미스트리 ──

export type SkillWorkoutTrackId =
  | 'perimeter_shooting'
  | 'lockdown_defense'
  | 'playmaking_craft'
  | 'rim_finishing'
  | 'paint_anchor'
  | 'two_way_athletics';

export interface SkillWorkoutTrackMeta {
  id: SkillWorkoutTrackId;
  label: string;
  shortLabel: string;
  primarySubAttr: keyof PlayerSubRatings;
  secondarySubAttr: keyof PlayerSubRatings;
  primaryDelta: number;
  secondaryDelta: number;
  targetBadgeId: BadgeId;
  accentColor: string;
  desc: string;
}

export interface SkillWorkoutSlot {
  slotIndex: 0 | 1 | 2;
  playerId: string | null;
  trackId: SkillWorkoutTrackId;
  progressPct: number; // 0..100
  sessionsCompleted: number;
  lastWorkoutDate: string | null;
}

export interface MentorPairing {
  slotIndex: 0 | 1 | 2;
  mentorId: string | null;
  menteeId: string | null;
  inheritedBadgeId: BadgeId | null;
  inheritanceProgressPct: number; // 0..100
  synergyBonusPct: number; // 10..20
  completedCount: number;
}

export interface CampUpgradeRecord {
  id: string;
  date: string;
  playerName: string;
  detail: string;
  kind: 'skill' | 'mentor';
}

export interface TrainingCampLabState {
  workoutSlots: SkillWorkoutSlot[];
  mentorPairings: MentorPairing[];
  drillCredits: number;
  completedUpgrades: CampUpgradeRecord[];
  lastCreditRefreshDate: string;
}

export interface StartingLineupChemistryReport {
  starters: {
    playerId: string;
    name: string;
    pos: string;
    ovr: number;
    age: number;
    threePt: number;
    perimeterDef: number;
    synergyTag: string;
  }[];
  chemistryScore: number; // 45..100
  netRtgBonus: number; // -1.2 .. +4.8
  spacingScore: number; // 0..100
  defenseScore: number; // 0..100
  playmakingScore: number; // 0..100
  activeMentorLinks: number;
  synergyHighlights: string[];
}

// ── Phase 39: NBA 구단주 이사회(Board of Governors) & 사무국 랜덤 이벤트 ──

export type BogProposalId =
  | 'lottery_anti_tank'
  | 'second_apron_relax_agg'
  | 'award_min_games_58'
  | 'cap_growth_tv_surge'
  | 'trade_cash_boost'
  | 'lottery_playin_boost';

export type OfficeEventVoteId =
  | 'office_global_games_tour'
  | 'office_nba_cup_boost'
  | 'office_tampering_referendum'
  | 'office_allstar_usa_vs_world'
  | 'office_load_mgmt_crackdown'
  | 'office_expansion_greenlight'
  | 'office_toggle_play_in'
  | 'office_toggle_award_65g'
  | 'office_toggle_2nd_apron_agg'
  | 'office_toggle_lottery_flat';

export type OfficeEventActionType = 'event' | 'add' | 'repeal';

export interface OfficeEventRandomSettings {
  randomEventsEnabled: boolean;
  randomFrequency: 'low' | 'normal' | 'chaos';
  voteVolatilityEnabled: boolean;
}

export type BogProposalCategory = 'lottery' | 'cba' | 'awards' | 'finance';

export interface ActiveLeagueRules {
  lotteryWeightsMode: 'standard_2026' | 'anti_tanking_flat' | 'playin_boost';
  secondApronAllowTwoPlayerAgg: boolean;
  awardMinGamesFullSeason: 65 | 58 | 70 | 0;
  tradeCashLimitBonus: number;
  capGrowthOverridePct: number | null;
  playInEnabled?: boolean;
  allStarFormat?: 'east_vs_west' | 'usa_vs_world';
  nbaCupBonusPoolEnabled?: boolean;
  strictLoadManagementPolicy?: boolean;
  expansionApproved?: boolean;
}

export interface TeamOwnerVoteEntry {
  teamId: string;
  teamAbbr: string;
  teamName: string;
  teamColor: string;
  ownerArchetype: OwnerArchetype;
  ownerArchetypeLabel: string;
  stance: 'yes' | 'no' | 'undecided';
  conviction: number;
  reason: string;
  isUserTeam: boolean;
  lobbiedByUser?: boolean;
}

export interface BogProposal {
  id: BogProposalId;
  season: string;
  category: BogProposalCategory;
  categoryLabel: string;
  title: string;
  summary: string;
  currentRuleText: string;
  proposedRuleText: string;
  proSummary: string;
  conSummary: string;
  threshold: number;
  totalTeams: number;
  userVote: 'yes' | 'no' | null;
  status: 'open' | 'passed' | 'rejected';
  teamVotes: TeamOwnerVoteEntry[];
  yesCount: number;
  noCount: number;
  undecidedCount: number;
  finalizedDate?: string;
}

export interface LeagueOfficeEventVote {
  id: OfficeEventVoteId;
  instanceId: string;
  season: string;
  actionType: OfficeEventActionType;
  actionBadgeLabel: string;
  issuedDate: string;
  deadlineDate: string;
  urgency: 'emergency' | 'seasonal' | 'commercial';
  isRandomTriggered: boolean;
  commissionerNote: string;
  title: string;
  summary: string;
  passEffectText: string;
  rejectEffectText: string;
  majorityType: 'simple' | 'supermajority';
  threshold: number;
  totalTeams: number;
  userVote: 'yes' | 'no' | null;
  status: 'open' | 'passed' | 'rejected';
  teamVotes: TeamOwnerVoteEntry[];
  yesCount: number;
  noCount: number;
  undecidedCount: number;
  finalizedDate?: string;
  targetToggleValue?: boolean | string | number;
}

export interface EnactedRuleRecord {
  id: string;
  proposalId: BogProposalId | OfficeEventVoteId;
  season: string;
  date: string;
  title: string;
  outcome: 'passed' | 'rejected';
  yesCount: number;
  noCount: number;
  threshold: number;
  effectSummary: string;
  source?: 'bog' | 'office_event';
  actionType?: OfficeEventActionType;
}

export interface BoardOfGovernorsState {
  sessionSeason: string;
  sessionTitle: string;
  proposals: BogProposal[];
  lobbyCreditsRemaining: number;
  maxLobbyCredits: number;
  activeRules: ActiveLeagueRules;
  enactedHistory: EnactedRuleRecord[];
  lastSummitSeasonYear: number;
  officeEvents?: LeagueOfficeEventVote[];
  triggeredOfficeEventIds?: OfficeEventVoteId[];
  officeEventSettings?: OfficeEventRandomSettings;
  lastOfficeEventRollDate?: string;
}
