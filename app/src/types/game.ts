export interface PlayerRatings {
  off: number;
  def: number;
  sht: number;
  ply: number;
  ath: number;
  iq: number;
}

export type LoadManagementPlan = 'normal' | 'rest_b2b' | 'minutes_cap' | 'rest_next';
export type InjuryRehabProtocol = 'conservative' | 'standard' | 'accelerated';

export interface Availability {
  sites?:import('../engine/injurySites').SiteSummary;
  year:number;
  missed:number;
  incidents:number;
  major:number;
  recurrence:number;
}

export interface PlayerInjury {
  site?:import('../engine/injurySites').Site;
  recurrence?:boolean;
  occurred?:string;
  missed?:number;
  rehabElapsed?:number;
  postMajor?:boolean;
  major?:'acl'|'achilles'|'other';
  carry?:number;
  team: string;
  injury: string;
  status: string;
  severity: 'season' | 'long' | 'managed';
  gamesOut: number;
  baseGamesOut?: number;
  rehabProtocol?: InjuryRehabProtocol;
  reinjuryRiskBonus?: number;
}

export interface PlayerInjuryHistoryEntry {
  date: string;
  injury: string;
  gamesMissed: number;
  rehabProtocol: InjuryRehabProtocol;
}

export interface ContractHistoryEntry {
  // 체결 당시의 구단 급여와 계약 조건으로 확정한다. 이후 이적·감액으로 바뀌지 않는다.
  lock?: 'bird' | 'extension' | 'designated';
  consent?: boolean;
  /** 제한적 FA 오퍼시트로 성립한 계약은 양쪽 모두 1년간 변경할 수 없다. */
  offerSheet?: boolean;
  /** 매칭 후 1년 동안 제안 구단으로의 이적은 금지된다. */
  matchedBidder?: string;
  season: string;
  date: string;
  teamAbbr: string;
  type: 'extension' | 'option' | 'draft' | 'fa_signing' | 'rfa_match' | 'sign_and_trade' | 'trade' | 'conversion' | 'initial';
  summary: string;
  annualSalary: number;
}

export interface RookieOption {
  year: number;
  seasonNumber: 3 | 4;
  salary: number;
  decision?: 'exercise' | 'decline';
}

export interface Player {
  playoffBarredYear?: number;
  serviceRecord?:import('../engine/contractRecord').ServiceRecord;
  availability?: Availability;
  recovery?:{remaining:number; risk:number; assignment?:string; restBackToBack?:boolean};
  injurySites?:import('../engine/injurySites').InjurySites;
  rebound?:number;
  salarySchedule?:import('../engine/financeBook').SalaryRow[];
  extendedIn?:number;
  renewedRookie?:number;
  rookieMaxRate?:0.25|0.30;
  awardEscalator?:number;
  rookieOptions?: RookieOption[];
  optionDeclined?: boolean;
  summerFocus?: string;
  contractEndYear?: number; // 마지막 시즌이 끝나는 해
  developmentProfile?: import('../engine/playerGrowth').DevelopmentProfile;
  id: string;
  name: string;
  pos: string;
  age: number;
  salary: number;
  contract: string;
  draft: string;
  isTwoWay: boolean;
  twoWayGames?: number;
  isExpiring: boolean;
  ovr: number;
  ratings: PlayerRatings;
  injury: PlayerInjury | null;
  rookieMeta?: RookieCeilingProfile;
  fatigue?: number; // 0..100
  loadManagement?: LoadManagementPlan;
  minuteCapGames?: number; // post-injury ramp-up games (<= 24 min)
  lastPlayedDate?: string;
  injuryHistory?: PlayerInjuryHistoryEntry[];
  contractHistory?: ContractHistoryEntry[];
  morale?: number; // 0..100
  roleSatisfaction?: 'thrilled' | 'happy' | 'neutral' | 'unhappy' | 'trade_request';
  roleExpectation?: 'franchise' | 'starter' | 'sixth_man' | 'rotation' | 'prospect';
  lastMeetingDate?: string;
  gLeagueAssigned?: boolean;
  gLeagueAdaptationGames?: number; // 3..0 post-recall adaptation games (§33)
  gLeagueStats?: {
    year?:number;
    mpg?:number;
    last?:string;
    recent?:{date:string;round:number;min:number;pts:number;reb:number;ast:number}[];
    gp: number;
    ppg: number;
    rpg: number;
    apg: number;
    fgPct: number;
    nbaAdjPpg: number; // 0.6x G-League Adj. (§33)
  };
}

export type BirdRightsType = 'full_bird' | 'early_bird' | 'non_bird' | 'none';
export type FaExceptionType =
  | 'qualifying'
  | 'cap_space'
  | 'full_bird'
  | 'early_bird'
  | 'non_bird'
  | 'non_tax_mle'
  | 'tax_mle'
  | 'room_mle'
  | 'bae'
  | 'vet_min'
  | 'two_way'
  | 'sign_and_trade';
export type ContractOptionType = 'none' | 'PO' | 'TO';

export interface FaPriorityProfile {
  money: number; // 0.2..0.6
  contender: number; // 0.1..0.45
  role: number; // 0.1..0.35
  loyalty: number; // 0.05..0.35
  label: string;
}

export interface FreeAgent {
  affiliate?:{team:string;year:number};
  gLeagueStats?:Player['gLeagueStats'];
  shortMarket?:{ask:number;years:number};
  serviceRecord?:import('../engine/contractRecord').ServiceRecord;
  serviceYears?:number;
  availability?: Availability;
  recovery?:{remaining:number; risk:number; assignment?:string; restBackToBack?:boolean};
  injurySites?:import('../engine/injurySites').InjurySites;
  rebound?:number;
  unsignedYears?:number;
  careerId?:string;
  summerInterest?: string[];
  minuteCapGames?:number;
  lastPlayedDate?:string;
  injury?: PlayerInjury | null;
  summerFocus?: string;
  declinedOptionLimit?: number;
  injuryHistory?: PlayerInjuryHistoryEntry[];
  contractHistory?: ContractHistoryEntry[];
  developmentProfile?: import('../engine/playerGrowth').DevelopmentProfile;
  id: string;
  name: string;
  pos: string;
  age: number;
  expectedDeal: string;
  askingSalary: number;
  draft: string;
  note: string;
  ovr: number;
  ratings: PlayerRatings;
  prevTeamId?: string;
  prevSalary?: number;
  isRfa?: boolean;
  qoExtended?: boolean;
  qoSalary?: number;
  birdRights?: BirdRightsType;
  capHold?: number;
  renounced?: boolean;
  priorities?: FaPriorityProfile;
  rookieMeta?: RookieCeilingProfile;
}

export interface TeamGM {
  personId?:string;
  personalTrust?:Record<string,number>;
  name: string;
  direction: string;
  financeStyle: string;
  tradeStance: string;
}

export interface TeamCoach {
  personId?:string;
  interimUntil?:string;
  name: string;
  archetype: string;
  note: string;
  hotSeat: number;
  rating?: number;
  salary?: number;
  yearsLeft?: number;
}

export type OwnerArchetype = 'win_now' | 'sustainable_contender' | 'tax_saver' | 'rebuilder';
export type OwnerGoalCategory = 'wins' | 'playoffs' | 'nba_cup' | 'finance' | 'youth' | 'roster';
export type StaffRole = 'head_coach' | 'offense_coord' | 'defense_coord' | 'medical_director' | 'player_dev';

export interface OwnerGoal {
  id: string;
  category: OwnerGoalCategory;
  title: string;
  description: string;
  targetLabel: string;
  currentLabel: string;
  progressPct: number; // 0..100
  status: 'in_progress' | 'achieved' | 'at_risk' | 'failed';
  trustReward: number;
  trustPenalty: number;
}

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  archetype: string;
  rating: number; // 68..96
  salary: number; // annual staff salary
  yearsLeft: number; // 1..4
  specialty: string;
  offBonus: number;
  defBonus: number;
  devBonus: number;
  medBonus: number; // % fatigue & injury risk reduction (0..25)
}

export interface FrontOfficeState {
  ownerName: string;
  ownerArchetype: OwnerArchetype;
  ownerTitle: string;
  ownerPhilosophy: string;
  gmTrust: number; // 0..100
  gmContractYears: number;
  gmCareerSeasons: number;
  staffBudget: number;
  goals: OwnerGoal[];
  coachMarket: StaffMember[];
  staffMarket: StaffMember[];
  firedCoaches: { name: string; date: string; record: string; buyout: number }[];
  lastEvaluationDate: string;
  warningSentThisSeason?: boolean;
}

export interface TeamPicks {
  ledger?:import('../engine/pickLedger').PickLedger;
  outgoing?: {year:string; round:1|2; to:string; sequence:number; asset:string}[];
  firstRound: Record<string, string>;
  secondRound: Record<string, string>;
}

export interface TeamTactics {
  offense: 'balanced' | 'pace_space' | 'motion' | 'paint_attack';
  defense: 'man' | 'switch_all' | 'drop' | 'press';
  pace: 'slow' | 'normal' | 'fast';
}

export interface Team {
  affiliateLog?: import('../engine/affiliateRecord').AffiliateLog;
  affiliateReviewDate?: string;
  staffGuarantee?:number;
  minutePlan?:Record<string,number>;
  campBonuses?:{id:string;name:string;bonus:number;year:number}[];
  twoWayUsage?:{year:number;used:number;spent?:number;converted:{id:string;name:string;date:string}[];added:string[]};
  availability?: Availability;
  people?:import('../engine/clubRelations').ClubRelations;
  finance?:import('../engine/financeBook').FinanceBook;
  campCount?: number;
  draftRights?: DraftRight[];
  id: string;
  name: string;
  abbr: string;
  conference: 'East' | 'West';
  division: string;
  colors: {
    primary: string;
    secondary: string;
  };
  payroll: number;
  deadCap: number;
  deadCapNote: string;
  statusNote: string;
  hardCap: '1st' | '2nd' | null;
  note: string;
  teamOvr: number;
  gm: TeamGM;
  relations?: Record<string, import('../engine/gmRelations').Relation>;
  tradeTalks?: Record<string, import('../engine/gmRelations').Talk>;
  coach: TeamCoach;
  staff?: Partial<Record<Exclude<StaffRole, 'head_coach'>, StaffMember>>;
  players: Player[];
  picks: TeamPicks;
  tactics?: TeamTactics;
  starterIds?: string[];
  wins: number;
  losses: number;
  homeWins: number;
  homeLosses: number;
  awayWins: number;
  awayLosses: number;
  pointsFor: number;
  pointsAgainst: number;
  streak: number; // +N win streak, -N loss streak
  last10: ('W' | 'L')[];
  chemistry?: number; // 0..100 locker-room chemistry
}

export interface CBAConfig {
  salaryFloor: number;
  salaryCap: number;
  luxuryTax: number;
  firstApron: number;
  secondApron: number;
  nonTaxMle: number;
  taxMle: number;
  roomMle: number;
  bae: number;
  twoWaySalary: number;
  vetMinCapHit: number;
  tradeCashLimit: number;
}

export interface DraftRight {
  prospect: DraftProspect;
  year: number;
  pick: number;
  playerDecision: boolean;
  projection?: DraftProjection;
  reports: {
    year: number; role: string; points: number; injured: boolean; dominant: boolean;
    club?: string; gp?: number; totalMin?: number; missed?: number;
    totalReb?: number; totalAst?: number;
  }[];
}
export interface DraftProspect {
  developmentProfile?: import('../engine/playerGrowth').DevelopmentProfile;
  reentry?: boolean;
  classSeed?: string;
  id: string;
  rank: number;
  name: string;
  pos: string;
  age: number;
  measurements: string;
  origin: string;
  archetype: string;
  potentialLabel: string;
  summary: string;
  ovr: number;
  potential: number;
  ratings: PlayerRatings;
}

export type NarrativeChoiceTone = 'supportive' | 'balanced' | 'firm' | 'provocative';

export interface NarrativeChoice {
  id: string;
  label: string;
  effectHint: string;
  ovrDelta?: number;
  hotSeatDelta?: number;
  injuryGamesDelta?: number;
  chemistryDelta?: number;
  moraleDelta?: number;
  mediaDelta?: number;
  gmRepDelta?: number;
  trustDelta?: number;
  tone?: NarrativeChoiceTone;
  logText: string;
}

export interface NarrativeEvent {
  id: string;
  category: string;
  title: string;
  description: string;
  targetPlayerId?: string;
  targetPlayerName?: string;
  choices: NarrativeChoice[];
}

export type DraftContractType = 'rookie_scale_1r' | 'second_round_std' | 'two_way' | 'stash';

export interface DraftPickSlot {
  year?:number;
  pickNumber: number; // 1..60
  round: 1 | 2;
  originalTeamId: string;
  ownerTeamId: string;
  viaNote?: string;
}

export interface DraftSelection {
  arrival?: string;
  reason?: string;
  publicRank?: number;
  boardRank?: number;
  projection?: DraftProjection;
  pickNumber: number;
  round: 1 | 2;
  teamId: string;
  originalTeamId: string;
  prospect: DraftProspect;
  salary: number;
  contractType: DraftContractType;
}

export interface DraftTradeOffer {
  id: string;
  pickNumber: number; // user's on-the-clock pick number
  proposingTeamId: string;
  proposingTeamAbbr: string;
  proposingGmName: string;
  targetPickOffered: number; // AI's later current-year pick offered in return
  extraPickNumbers: number[]; // additional current-year picks offered by AI
  extraFuturePicks: { year: string; round: '1R' | '2R'; desc: string; assetId?:string }[];
  extraPlayerIds: string[];
  pitch: string;
  valueRatio: number;
}

export interface DraftNightTradeProposal {
  partnerTeamId: string;
  userGivePickNumbers: number[];
  partnerGivePickNumbers: number[];
  userGiveFuturePicks: { year: string; round: '1R' | '2R'; desc: string; assetId?:string }[];
  partnerGiveFuturePicks: { year: string; round: '1R' | '2R'; desc: string; assetId?:string }[];
  userGivePlayerIds: string[];
  partnerGivePlayerIds: string[];
}

export interface FaContractOffer {
  id: string;
  faId: string;
  teamId: string;
  teamAbbr: string;
  years: number; // 1..5
  firstYearSalary: number;
  annualRaisePct: number; // 0.05 or 0.08
  totalValue: number;
  option: ContractOptionType;
  hasNtc: boolean;
  exceptionUsed: FaExceptionType;
  submittedDate: string;
  status: 'pending' | 'verbal_agreed' | 'offer_sheet_rfa' | 'signed' | 'matched' | 'declined';
  rfaMatchDeadline?: string;
  rfaReceipt?: { date: string; period: 'moratorium' | 'am' | 'pm' };
  matchedBidder?: string;
  /** 선수가 동의하지 않은 사용자 제안. 재협상 대기 중에는 AI가 대신 서명하지 않는다. */
  awaitingRevision?: boolean;
  interestScore: number;
}

export interface TeamExceptionUsage {
  nonTaxMleUsed: number;
  taxMleUsed: number;
  roomMleUsed: number;
  baeUsed: boolean;
  usedCapSpace: boolean;
  sntAcquired: boolean;
}

export interface SignAndTradeProposal {
  faId: string;
  receivingTeamId: string;
  originTeamId: string;
  years: number; // 3 or 4
  firstYearSalary: number;
  option: ContractOptionType;
  sendPlayerIds: string[];
  sendPicks: { year: string; round: '1R' | '2R'; desc: string; assetId?:string }[];
}

export interface CompletedFaSigning {
  faId?:string;
  playerId?:string;
  id: string;
  date: string;
  faName: string;
  pos: string;
  ovr: number;
  teamId: string;
  teamAbbr: string;
  years: number;
  firstYearSalary: number;
  totalValue: number;
  exceptionUsed: FaExceptionType;
  contractLabel: string;
  wasRfaMatch?: boolean;
  wasSignAndTrade?: boolean;
  fromTeamId?: string;
}

export interface FreeAgencyState {
  offseasonYear: number;
  currentDate: string; // YYYY-07-01 .. YYYY-07-30
  moratoriumEndDate: string; // YYYY-07-06
  closingDate: string; // YYYY-07-30
  isMoratorium: boolean;
  offers: FaContractOffer[];
  teamExceptions: Record<string, TeamExceptionUsage>;
  completedSignings: CompletedFaSigning[];
}

export interface DraftLotteryEntry {
  id: string;
  firstWeight?: number;
  weight: number;
  start: number;
  finish: number;
  group?: 'floor' | 'outside' | 'playin78' | 'playin910';
  earliest?: 1 | 2 | 6;
  provisional?: boolean;
  second?: number;
  rawFinish?: number;
  demoted?: boolean;
}

export interface OffseasonState {
  summer?: import('../engine/summer').SummerLeagueState;
  lottery?: DraftLotteryEntry[];
  draftYear: number;
  stage: 'lottery' | 'draft' | 'udfa_tw' | 'free_agency' | 'ready_next_season';
  draftOrder: string[]; // 60 ownerTeamIds (1R #1..30 + 2R #31..60)
  pickSlots: DraftPickSlot[]; // 60 detailed pick slots
  currentPickIdx: number; // 0..59
  availableProspects: DraftProspect[];
  selections: DraftSelection[];
  activeTradeOffers: DraftTradeOffer[];
  udfaSignedIds: string[];
  draftTradesCount: number;
}

export interface LeagueDataFile {
  meta: {
    season: string;
    startDate: string;
    startPhase: string;
    generatedFrom: string;
  };
  cba: CBAConfig;
  teams: Team[];
  freeAgents: FreeAgent[];
  draft2027: DraftProspect[];
}

export type ScheduleEventType =
  | 'preseason'
  | 'regular'
  | 'opening_night'
  | 'nba_cup_group'
  | 'nba_cup_qf'
  | 'nba_cup_sf'
  | 'nba_cup_final'
  | 'christmas'
  | 'mlk_day';

export interface ScheduledGame {
  possessions?:number;
  overtimes?:number;
  id: string;
  date: string;
  homeTeamId: string;
  awayTeamId: string;
  isPreseason: boolean;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
  eventType?: ScheduleEventType;
  eventLabel?: string;
  cupGroup?: string;
  /** False for preseason and NBA Cup knockout tournament games (keeps exact 82-game standings integrity) */
  countsForStandings?: boolean;
}

export interface NbaCupGroupStanding {
  teamId: string;
  wins: number;
  losses: number;
  pointDiff: number;
  pointsFor: number;
  gamesPlayed: number;
}

export interface NbaCupMatchup {
  id: string;
  round: 'qf' | 'sf' | 'final';
  conference: 'East' | 'West' | 'Final';
  label: string;
  date: string;
  homeTeamId: string | null;
  awayTeamId: string | null;
  homeSeed?: number;
  awaySeed?: number;
  gameId?: string;
  homeScore?: number;
  awayScore?: number;
  winnerId: string | null;
}

export interface NbaCupState {
  season: string;
  stage: 'group' | 'qf' | 'sf' | 'final' | 'complete';
  /** 6 groups: 'East Group A'..'West Group C' -> 5 teamIds each */
  groups: Record<string, string[]>;
  knockout: NbaCupMatchup[];
  championId: string | null;
  runnerUpId: string | null;
  cupMvp: {
    playerId: string;
    name: string;
    teamId: string;
    pts: number;
    reb: number;
    ast: number;
  } | null;
}

export interface PlayerBoxLine {
  started?:boolean;
  seconds?:number;
  fouls?:number;
  tov?: number;
  playerId: string;
  name: string;
  pos: string;
  min: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
}

export interface GameResult {
  seriesPlan?: import('../engine/seriesDefense').SeriesPlan;
  possessions?:number;
  gameId: string;
  date: string;
  isPreseason: boolean;
  isPlayoff?: boolean;
  roundLabel?: string;
  eventType?: ScheduleEventType;
  eventLabel?: string;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  homeQuarters: number[];
  awayQuarters: number[];
  overtime: boolean;
  homeBox: PlayerBoxLine[];
  awayBox: PlayerBoxLine[];
}

export type LiveFoulStrategy = 'normal' | 'protect_lead' | 'clutch_hero' | 'intentional_foul';

export interface LiveShotPoint {
  id: string;
  quarter: number;
  clock: string;
  teamId: string;
  playerId: string;
  playerName: string;
  /** 0..100 horizontal half-court coordinate (50 = hoop center) */
  x: number;
  /** 0..100 vertical half-court coordinate (8 = hoop, 92 = half-court line) */
  y: number;
  made: boolean;
  points: 2 | 3;
  shotType: string;
}

export interface LivePlayEvent {
  foul?:import('../engine/foulRules').FoulRecord;
  id: string;
  seq: number;
  quarter: number;
  clock: string;
  teamId: string;
  text: string;
  type:
    | 'score_2'
    | 'score_3'
    | 'ft'
    | 'foul'
    | 'miss'
    | 'turnover'
    | 'steal'
    | 'block'
    | 'timeout'
    | 'sub'
    | 'quarter'
    | 'clutch';
  homeScore: number;
  awayScore: number;
  winProbHome: number;
  highlight?: boolean;
}

export interface LivePlayerState {
  started?:boolean;
  developmentMinutes?: boolean;
  minuteLimit?: number;
  targetMinutes?: number;
  plannedMinutes?:number;
  shotProfile?: ReturnType<typeof import('../engine/scoutingProfiles').shotProfile>;
  playerId: string;
  name: string;
  pos: string;
  ovr: number;
  ratings: PlayerRatings;
  onCourt: boolean;
  stamina: number; // 0..100
  fouls: number; // 0..6
  secondsPlayed: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm: number;
  fta: number;
}

export interface LiveMatchState {
  seriesForm?: number;
  seriesPlan?: import('../engine/seriesDefense').SeriesPlan;
  homeEdge?: number;
  mode: 'schedule' | 'playoff' | 'summer';
  randomState?: number;
  gameId: string;
  playoffSeriesId?: string;
  roundLabel?: string;
  date: string;
  isPreseason: boolean;
  isPlayoff: boolean;
  eventType?: ScheduleEventType;
  eventLabel?: string;
  countsForStandings: boolean;
  homeTeamId: string;
  awayTeamId: string;
  userTeamId: string;
  homeB2B: boolean;
  awayB2B: boolean;
  quarter: number; // 1..4, 5+ OT
  clockSec: number; // 720..0 (300..0 OT)
  possessionTeamId: string;
  possessions?:number;
  secondChance?:boolean;
  inboundClock?:number;
  lateFouls?:Record<string,number>;
  homeScore: number;
  awayScore: number;
  homeQuarters: number[];
  awayQuarters: number[];
  homeTimeoutsLeft: number;
  awayTimeoutsLeft: number;
  homeTeamFouls: number;
  awayTeamFouls: number;
  homeTactics: TeamTactics;
  awayTactics: TeamTactics;
  userCoaching: {
    foulStrategy: LiveFoulStrategy;
    focusPlayerId: string | null;
    momentumBoost: number; // decays over next possessions after timeout
    autoFoul?: boolean;
    autoRotate: boolean; // coach auto-manages user subs by stamina/fouls when true
  };
  homePlayers: LivePlayerState[];
  awayPlayers: LivePlayerState[];
  plays: LivePlayEvent[];
  shots: LiveShotPoint[];
  winProbTimeline: { step: number; quarter: number; clock: string; homePct: number }[];
  status: 'pregame' | 'playing' | 'timeout' | 'quarter_break' | 'finished';
  overtime: boolean;
  committed: boolean;
}

export interface PlayerSeasonStats {
  prospectId?: string;
  draftYear?: number;
  stints?:{teamId:string;first:string;last:string;gp:number;min:number;pts:number}[];
  twentyMinutes?:number;
  fifteenMinutes?:number;
  starts?:number;
  tov?:number;
  playerId: string;
  name: string;
  teamId: string;
  pos: string;
  gp: number;
  min: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  ftm?: number;
  fta?: number;
}

export interface PlayoffSeries {
  id: string;
  round: 0 | 1 | 2 | 3 | 4; // 0 = Play-In, 1 = R1, 2 = Semis, 3 = Conf Finals, 4 = NBA Finals
  conference: 'East' | 'West' | 'Finals';
  label: string;
  highSeedId: string;
  lowSeedId: string;
  highSeedNum: number;
  lowSeedNum: number;
  highWins: number;
  lowWins: number;
  bestOf: 1 | 7;
  winnerId: string | null;
  lastGame?: GameResult;
  games?: GameResult[];
}

export interface PlayoffState {
  apronAtClose?: string[];
  opening?: string;
  roundStart?: string;
  seed?: number;
  stage: 'playin_1' | 'playin_2' | 'r1' | 'r2' | 'cf' | 'finals' | 'complete';
  eastSeeds: string[]; // 1..10
  westSeeds: string[]; // 1..10
  series: PlayoffSeries[];
  championId: string | null;
  finalsMvp: { playerId?: string; games?: number; name: string; teamId: string; ppg: number; rpg: number; apg: number } | null;
}

export type InboxCategory = 'owner' | 'assistant' | 'coach' | 'medical' | 'scouting' | 'media';

export interface InboxMessage {
  id: string;
  date: string;
  category: InboxCategory;
  senderName: string;
  senderRole: string;
  subject: string;
  body: string;
  read: boolean;
  requiresAction: boolean;
  resolvedChoiceLabel?: string;
  choices?: NarrativeChoice[];
  targetPlayerId?: string;
  quickLinkTab?: string;
  quickLinkLabel?: string;
  applyRecommendedTactics?: TeamTactics;
  tradeOffer?: IncomingTradeOffer;
}

export interface TradePlayerTransfer {
  playerId: string;
  fromTeamId: string;
  toTeamId: string;
}

export interface TradePickTransfer {
  assetId?:string;
  protection?:import('../engine/pickLedger').Protection;
  year: string;
  round: '1R' | '2R';
  desc: string;
  fromTeamId: string;
  toTeamId: string;
}

export interface MultiTeamTradeProposal {
  teamIds: string[]; // 2~4구단
  swap?:import('../engine/pickLedger').PickSwap;
  playerTransfers: TradePlayerTransfer[];
  pickTransfers: TradePickTransfer[];
}

export interface IncomingTradeOffer {
  id: string;
  inboxMessageId: string;
  proposingTeamId: string;
  proposingTeamAbbr: string;
  proposingGmName: string;
  date: string;
  expiresDate: string;
  reason: string;
  proposal: MultiTeamTradeProposal;
  status: 'pending' | 'accepted' | 'rejected' | 'countered' | 'expired';
}

export interface LeagueTradeTeamSummary {
  receivedPlayerIds?:string[];
  teamId: string;
  receivedPlayers: string[];
  receivedPicks: string[];
}

export interface LeagueTradeRecord {
  // 거래 시점의 단장 ID. null은 공석, 값이 없으면 과거 저장에서 확정할 수 없는 기록이다.
  gmAtTrade?: Partial<Record<string,string|null>>;
  id: string;
  date: string;
  season: string;
  isMultiTeam: boolean;
  isAiGenerated: boolean;
  teams: string[];
  headline: string;
  summary: LeagueTradeTeamSummary[];
}

export interface ActivityLog {
  id: string;
  date: string;
  type: 'signing' | 'waive' | 'system' | 'injury' | 'game' | 'trade';
  message: string;
}

export interface AwardWinner {
  playerId: string;
  name: string;
  teamId: string;
  pos: string;
  ovr: number;
  gp: number;
  ppg: number;
  rpg: number;
  apg: number;
  spg: number;
  bpg: number;
  fgPct: number;
  score: number;
}

export interface SeasonAwards {
  season: string;
  mvp: AwardWinner | null;
  dpoy: AwardWinner | null;
  roy: AwardWinner | null;
  sixthMan: AwardWinner | null;
  allNbaFirst: AwardWinner[];
  allNbaSecond: AwardWinner[];
  allNbaThird: AwardWinner[];
}

export interface AllStarPlayerEntry {
  playerId: string;
  name: string;
  teamId: string;
  teamAbbr: string;
  teamColor: string;
  conference: 'East' | 'West';
  pos: string;
  ovr: number;
  role: 'starter' | 'reserve';
  isCaptain?: boolean;
  ppg: number;
  rpg: number;
  apg: number;
  spg: number;
  bpg: number;
  tpmPg: number;
  voteScore: number;
  fanVotes: number;
}

export interface ThreePointContestantResult {
  playerId: string;
  name: string;
  teamId: string;
  teamColor: string;
  sht: number;
  tpmPg: number;
  round1Score: number;
  racksRound1: number[]; // 5 racks + 2 starry deep shots = 6 entries (or 5 racks + starry)
  finalScore?: number;
  racksFinal?: number[];
  isChampion?: boolean;
}

export interface DunkContestAttempt {
  dunkName: string;
  score: number; // 38.0 .. 50.0
}

export interface DunkContestantResult {
  playerId: string;
  name: string;
  teamId: string;
  teamColor: string;
  ath: number;
  round1Dunks: DunkContestAttempt[];
  round1Total: number;
  finalDunks?: DunkContestAttempt[];
  finalTotal?: number;
  isChampion?: boolean;
}

export interface AllStarGameBoxLine {
  playerId: string;
  name: string;
  teamId: string;
  teamColor: string;
  pos: string;
  starter: boolean;
  min: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
}

export interface AllStarGameResult {
  date: string;
  hostCity: string;
  eastScore: number;
  westScore: number;
  eastQuarters: number[];
  westQuarters: number[];
  winner: 'East' | 'West';
  eastBox: AllStarGameBoxLine[];
  westBox: AllStarGameBoxLine[];
  highlights: string[];
  mvp: {
    playerId: string;
    name: string;
    teamId: string;
    conference: 'East' | 'West';
    pts: number;
    reb: number;
    ast: number;
    tpm: number;
  };
}

export interface AllStarWeekendState {
  season: string;
  year: number;
  hostCity: string;
  selectionDate: string;
  eventStartDate: string;
  eventEndDate: string;
  stage: 'preview' | 'selected' | 'saturday_done' | 'complete';
  eastRoster: AllStarPlayerEntry[];
  westRoster: AllStarPlayerEntry[];
  threePointContest: {
    completed: boolean;
    contestants: ThreePointContestantResult[];
    championId: string | null;
    championName: string | null;
    championTeamId: string | null;
  } | null;
  dunkContest: {
    completed: boolean;
    contestants: DunkContestantResult[];
    championId: string | null;
    championName: string | null;
    championTeamId: string | null;
  } | null;
  gameResult: AllStarGameResult | null;
}

/** 6월 정산 직후 25세 이하이며 종합 능력이 2점 이상 오른 소속 선수. */
export interface YouthProgress {
  leap?: import('../engine/developmentLeap').LeapRecord;
  club: string;
  gm: string | null;
  id: string;
  name: string;
  age: number;
  before: number;
  after: number;
}

export interface SeasonHistoryRecord {
  growth?: YouthProgress[];
  retirements?:{id:string;name:string;ovr:number;teamId:string;age?:number;medical?:boolean}[];
  league?:import('../engine/seasonReport').SeasonReport;
  season: string;
  seasonStartYear: number;
  championId: string | null;
  championName: string;
  runnerUpId: string | null;
  runnerUpName: string;
  finalsMvp: { playerId?: string; games?: number; name: string; teamId: string; ppg: number; rpg: number; apg: number } | null;
  userTeamId: string;
  userRecord: string;
  userConfRank: number;
  awards: SeasonAwards;
  scoringLeader: AwardWinner | null;
  reboundLeader: AwardWinner | null;
  assistLeader: AwardWinner | null;
  tradeCount: number;
  cupChampionId?: string | null;
  cupChampionName?: string;
  cupMvpName?: string;
  allStarWinner?: 'East' | 'West';
  allStarMvpName?: string;
  allStarMvpTeamId?: string;
  threePointChampName?: string;
  dunkChampName?: string;
}

export interface PlayerCareerStats {
  route?: import('../engine/prospectJourney').ProSeason[];
  prospectId?:string;
  draftYear?:number;
  absences?:number;
  minutes?:number;
  rotationSeasons?:number;
  playerId: string;
  name: string;
  pos: string;
  lastTeamId: string;
  seasons: number;
  gp: number;
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  mvps: number;
  finalsMvps: number;
  dpoys: number;
  roys: number;
  sixthManAwards: number;
  allNbaFirst: number;
  allNbaSecond: number;
  allNbaThird: number;
  championships: number;
  allStarSelections?: number;
  allStarMvps?: number;
  threePointTitles?: number;
  dunkTitles?: number;
  retiredSeason?: string;
  hofScore: number;
}

export interface HallOfFameInductee {
  playerId: string;
  name: string;
  pos: string;
  primaryTeamId: string;
  inductedSeason: string;
  hofScore: number;
  seasons: number;
  totalPts: number;
  careerPpg: number;
  careerRpg: number;
  careerApg: number;
  mvps: number;
  finalsMvps: number;
  championships: number;
  allNbaTotal: number;
  summary: string;
}

export type ScoutRegion = 'domestic' | 'international';
export type ScoutingConfidence = 'media' | 'scouted' | 'workout';
export type SkillGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface DraftProjection {
  current: [number, number];
  ceiling: [number, number];
  sources: number;
  interview?: string;
  followUp?: string;
  workout?: boolean;
}

export interface RookieCeilingProfile {
  debut?: { age: number; ovr: number };
  entryYear?: number;
  careerId?: string;
  combineSummary?: string;
  arrival?: string;
  evaluation?: DraftProjection;
  prospectId?: string;
  draftYear: number;
  draftPick: number;
  yearsPro: number; // 0 = rookie, 1 = 2nd year, 2+ = 3rd year+
  trueCeiling: number; // hidden true ceiling used for multi-year growth
  initialEstimate: string;
  currentEstimate: string;
  trajectoryNote: string;
  confidenceStage: '초기 윤곽 (1년차)' | '성장 곡선 확인 (2년차)' | '실링 윤곽 확정 (3년차+)';
}

export interface ScoutStaffMember {
  itinerary?: string[];
  localVisits?: Record<string, number>;
  repeatTrips?: number;
  years?: number;
  followUp?: boolean;
  id: string;
  name: string;
  roleTitle: string;
  region: ScoutRegion;
  specialty: string;
  assignedProspectId: string | null;
  assignedProspectName?: string;
  startedDate: string | null;
  completeDate: string | null;
}

export interface CombineMeasurables {
  barefootHeight: string;
  wingspan: string;
  standingReach: string;
  maxVertical: string;
  laneAgility: string;
  threeQuarterSprint: string;
  athleticVerdict: string;
  benchPress?: string;
}

export type InterviewTopic = 'role' | 'pressure' | 'habits' | 'future';
export type WorkoutFocus = 'shooting' | 'creation' | 'defense';
export type MedicalFinding = 'clear' | 'monitor' | 'review' | 'unknown';
export interface ScoutObservation {
  scoutId: string;
  name: string;
  date: string;
  games: number;
  method: string;
  current: number;
  ceiling: number;
  currentError: number;
  ceilingError: number;
  ratings: PlayerRatings;
}

export interface ProspectScoutReport {
  setbacks?: { date: string; returnOn: string }[];
  visits?: ScoutObservation[];
  marketRank?: number;
  history?: { date: string; rank: number }[];
  games?: ProspectGame[];
  cold?: boolean;
  combine?: {
    attendance: 'full' | 'limited' | 'absent' | 'outside';
    medical: MedicalFinding;
    makes?: number;
    scrimmage?: string;
    score?: number;
    star?: boolean;
    measurements?: CombineMeasurables;
    skills?: { handle: 'A' | 'B' | 'C'; pickRoll: number; passing: number };
    publicInterview?: 'S' | 'A' | 'B' | 'C';
    parts?: {
      body: number;
      exercise: number;
      drills: number;
      scrim: number;
      medical: number;
      interview: number;
    };
    rank: number;
  };
  booking?: { focus: WorkoutFocus; topic?: InterviewTopic; invited: string; replyOn: string; trainOn?: string };
  workout?: {
    focus: WorkoutFocus;
    topic?: InterviewTopic;
    followUp?: { topic: InterviewTopic; answer: string };
    observation: ScoutObservation;
    drills: { label: string; score: number; attempts: number }[];
    interview: string;
    medical: MedicalFinding;
    leaked: boolean;
    caution?: string;
  };
  prospectId: string;
  stage: ScoutingConfidence;
  region: ScoutRegion;
  mediaTier: string;
  mediaBlurb: string;
  scoutedDate?: string;
  scoutName?: string;
  trueRoleProjection?: string;
  currentReadiness?: string;
  ceilingEstimate?: string;
  floorEstimate?: string;
  grades?: Record<keyof PlayerRatings, SkillGrade>;
  strengths?: string[];
  weaknesses?: string[];
  riskNote?: string;
  riskTone?: 'steal' | 'bust' | 'accurate';
  workoutDate?: string;
  workoutStatus?: 'none' | 'invited' | 'scheduled' | 'completed' | 'declined';
  workoutDeclineReason?: string;
  workEthicGrade?: string;
  tacticalFitPct?: number;
  tacticalFitNote?: string;
  nbaComp?: string;
  combineEarly?: CombineMeasurables;
}

export interface DraftArchive {
  undrafted?:string[];
  reviews?: { year: number; summary: string; bands?:import('../engine/seasonReport').OutcomeBand[] }[];
  year: number;
  rows: {
    pick: number;
    teamId: string;
    name: string;
    pos: string;
    prospectId: string;
    rank: number;
    boardRank?: number;
    reason?: string;
    projection?: DraftProjection;
    rookieOvr: number;
    contract: DraftContractType;
    arrival?: string;
  }[];
}

export interface ProspectGame {
  healthyDnp?: boolean;
  club?: string;
  opponent?: string;
  round?: 'season' | 'semi' | 'final';
  fgm?: number;
  fga?: number;
  three?: number;
  tpa?: number;
  ft?: number;
  fta?: number;
  date: string;
  points: number;
  assists: number;
  rebounds: number;
  minutes: number;
  teamPoints: number;
  opponentPoints: number;
}

export interface ScoutingState {
  world?: import('../engine/prospectWorld').ProspectWorld;
  gamesThrough?: string;
  tripBudget?: number;
  tripSpent?: number;
  archive?: DraftArchive[];
  aiWorkouts?: Record<string, string[]>;
  roundDue?: string;
  draftYear: number;
  staff: ScoutStaffMember[];
  combineCompleted: boolean;
  combineDate: string;
  workoutsUsed: number;
  workoutsMax: number;
  reports: Record<string, ProspectScoutReport>;
  bigBoardIds: string[];
}

export interface SaveSlotMeta {
  slotId: number;
  saveName: string;
  timestamp: string;
  season: string;
  currentDate: string;
  gamePhase: string;
  userTeamId: string;
  userTeamName: string;
  teamRecord: string;
  payroll: number;
  version: string;
}

export type MediaPostCategory = 'press' | 'locker' | 'rumor' | 'league' | 'asia' | 'momentum';
export type MediaSentiment = 'positive' | 'neutral' | 'negative';

export interface MediaPost {
  id: string;
  date: string;
  outlet: string;
  handle: string;
  category: MediaPostCategory;
  headline: string;
  body: string;
  sentiment: MediaSentiment;
  likes: number;
}

export interface PressConferenceTopic {
  id: string;
  date: string;
  category: string;
  reporter: string;
  outlet: string;
  contextTag: string;
  question: string;
  targetPlayerId?: string;
  choices: NarrativeChoice[];
}

export type PlayerMeetingTopicType = 'role' | 'contract' | 'chemistry' | 'mentorship' | 'slump';

export interface PlayerMeetingTopic {
  id: string;
  playerId: string;
  playerName: string;
  playerPos: string;
  playerOvr: number;
  playerAge: number;
  topicType: PlayerMeetingTopicType;
  title: string;
  playerQuote: string;
  currentMorale: number;
  choices: NarrativeChoice[];
}

export interface GmReputationProfile {
  overall: number; // 0..100
  grade: 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C';
  playerLoyalty: number; // 0..100
  mediaSavvy: number; // 0..100
  negotiation: number; // 0..100
  culture: number; // 0..100
}

export interface NarrativeHistoryItem {
  pressAnswer?: { choice: string; subject?: string };
  id: string;
  date: string;
  type: 'meeting' | 'press' | 'narrative';
  title: string;
  choiceLabel: string;
  summary: string;
}

export interface LockerRoomState {
  teamChemistry: number; // 0..100
  chemistryTrend: number; // recent delta
  lockerMorale: number; // 0..100 average roster morale
  mediaSentiment: number; // 0..100
  mediaTrend: number;
  momentumStreak: number; // current win/loss streak psychological momentum
  gmReputation: GmReputationProfile;
  activePressConference: PressConferenceTopic | null;
  pressCooldownUntil: string | null;
  meetingsCompleted: number;
  pressConferencesCompleted: number;
  mediaFeed: MediaPost[];
  resolvedHistory: NarrativeHistoryItem[];
}

export type TrainingFocus = 'shooting' | 'defense' | 'playmaking' | 'athleticism' | 'iq_offense';

export interface TrainingSlot {
  slotIndex: 0 | 1 | 2;
  playerId: string | null;
  focus: TrainingFocus;
  progress: number; // 0..100
  completedCount: number;
  assignedDate: string | null;
}

export interface PowerRankingSnapshot {
  date: string;
  ranks: Record<string, number>; // teamId -> 1..30
}

export interface TrainingBreakthroughItem {
  id: string;
  date: string;
  playerId: string;
  playerName: string;
  focus: TrainingFocus;
  summary: string;
}

export interface DevelopmentState {
  affiliateName: string;
  trainingSlots: TrainingSlot[];
  prevPowerRanks: PowerRankingSnapshot | null;
  lastProgressDate: string | null;
  totalBreakthroughs: number;
  recentBreakthroughs: TrainingBreakthroughItem[];
}

export interface TeamPowerRankingEntry {
  rank: number;
  prevRank: number;
  delta: number; // +N moved up, -N moved down
  teamId: string;
  abbr: string;
  name: string;
  conference: 'East' | 'West';
  colors: { primary: string; secondary: string };
  wins: number;
  losses: number;
  winPct: number;
  last10Wins: number;
  last10Losses: number;
  streak: number;
  teamOvr: number;
  ortg: number;
  drtg: number;
  netRtg: number;
  mov: number;
  pace: number;
  sos: number; // 0..100 opponent average win% * 100
  sosLabel: '어려움' | '보통' | '쉬움';
  powerScore: number;
  tierLabel: '우승 후보' | '플레이오프 강호' | '플레이인 경쟁' | '리빌딩';
  isProjected: boolean;
}

export interface PlayerAdvancedStatEntry {
  playerId: string;
  name: string;
  teamId: string;
  pos: string;
  age: number;
  ovr: number;
  gp: number;
  mpg: number;
  ppg: number;
  rpg: number;
  apg: number;
  spg: number;
  bpg: number;
  fgPct: number;
  tpPct: number;
  efgPct: number;
  tsPct: number;
  per: number;
  usgPct: number;
  gameScore: number;
}

export type WarRoomStage = 'pre_deadline' | 'panic_window' | 'deadline_day' | 'buyout_season' | 'closed';

export interface WaiverWireEntry {
  id: string;
  player: Player;
  waivedByTeamId: string;
  waivedByAbbr: string;
  waivedDate: string;
  expiresDate: string; // +2 days (48h NBA waiver window)
  originalSalary: number;
  reason: 'waived' | 'buyout_waived';
  forgivenAmount?: number;
  claimTeamIds: string[];
  status: 'on_waivers' | 'claimed' | 'cleared';
  claimedByTeamId?: string;
  resolvedDate?: string;
}

export interface BuyoutCandidate {
  id: string;
  player: Player;
  prevTeamId: string;
  prevTeamAbbr: string;
  previousSalary: number; // Used for 2026-27 CBA 1st/2nd Apron (> Non-Tax MLE) buyout restriction
  forgivenAmount: number;
  buyoutDate: string;
  playoffEligible: boolean; // Waived on or before March 1
  interestTeamIds: string[];
  status: 'available' | 'signed';
  signedByTeamId?: string;
  signedDate?: string;
}

export interface DeadlineRumorItem {
  playerId?:string;
  playerName?:string;
  sourceTeam?:string;
  targetTeam?:string;
  id: string;
  date: string;
  urgency: 'breaking' | 'hot' | 'buzz';
  reporter: string;
  headline: string;
  detail: string;
  involvedTeams: string[];
}

export interface DeadlineMarketState {
  season: string;
  deadlineDate: string;
  buyoutEligibilityDate: string; // March 1 playoff eligibility deadline
  warRoomStage: WarRoomStage;
  waiverWire: WaiverWireEntry[];
  buyoutMarket: BuyoutCandidate[];
  rumors: DeadlineRumorItem[];
  waiverPriorityOrder: string[]; // Reverse standings order (index 0 = #1 highest priority)
  lastProcessedDate: string | null;
  deadlineWaveTriggered: boolean;
  buyoutWaveTriggered: boolean;
}

export interface PersistedGameSnapshot {
  meta: SaveSlotMeta;
  state: {
    wire?: import('../engine/wireModel').NewsWire;
    jobs?: import('../engine/personnel').Employment;
    season: string;
    currentDate: string;
    gamePhase: string;
    userTeamId: string;
    teams: Team[];
    freeAgents: FreeAgent[];
    logs: ActivityLog[];
    schedule?: ScheduledGame[];
    nbaCup?: NbaCupState | null;
    showcaseResults?: Record<string, GameResult>;
    recentResults?: GameResult[];
    playerStats?: Record<string, PlayerSeasonStats>;
    playoffs?: PlayoffState | null;
    offseason?: OffseasonState | null;
    summerLive?: LiveMatchState;
    lastSummer?: import('../engine/summer').SummerLeagueState | null;
    freeAgency?: FreeAgencyState | null;
    inbox?: InboxMessage[];
    prepReviewed?: boolean;
    leagueTrades?: LeagueTradeRecord[];
    userTradeBlockIds?: string[];
    scouting?: ScoutingState | null;
    upcomingDraftClass?: DraftProspect[];
    cba?: CBAConfig;
    currentAwards?: SeasonAwards | null;
    seasonHistory?: SeasonHistoryRecord[];
    careerStats?: Record<string, PlayerCareerStats>;
    hallOfFame?: HallOfFameInductee[];
    frontOffice?: FrontOfficeState | null;
    allStar?: AllStarWeekendState | null;
    lockerRoom?: LockerRoomState | null;
    development?: DevelopmentState | null;
    deadlineMarket?: DeadlineMarketState | null;
  };
}


