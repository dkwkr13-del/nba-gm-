export interface PlayerRatings {
  off: number;
  def: number;
  sht: number;
  ply: number;
  ath: number;
  iq: number;
}

export interface PlayerSubRatings {
  // 슈팅 (5)
  midRange: number;
  threePoint: number;
  freeThrow: number;
  offDribbleShot: number;
  shotIQ: number;
  // 마무리 (6)
  closeShot: number;
  drivingLayup: number;
  drivingDunk: number;
  standingDunk: number;
  postControl: number;
  drawFoul: number;
  // 플레이메이킹 (5)
  passAccuracy: number;
  passVision: number;
  ballHandle: number;
  speedWithBall: number;
  passIQ: number;
  // 수비 (5)
  perimeterDef: number;
  interiorDef: number;
  steal: number;
  block: number;
  helpDefIQ: number;
  // 피지컬 (6)
  speed: number;
  agility: number;
  strength: number;
  vertical: number;
  stamina: number;
  hustle: number;
  // 리바운드 (3)
  offRebound: number;
  defRebound: number;
  boxout: number;
}

export interface PlayerTendencies {
  // 샷 존 (5)
  shotRim: number;
  shotClose: number;
  shotMid: number;
  shotThree: number;
  shotPost: number;
  // 공격 방식 (5)
  drive: number;
  pullUp: number;
  catchAndShoot: number;
  stepBack: number;
  drawFoul: number;
  // 볼 분배 · 운영 (4)
  touches: number;
  passOut: number;
  pickAndRoll: number;
  transition: number;
  // 수비 · 리바운드 (4)
  contestShot: number;
  passInterception: number;
  onBallSteal: number;
  crashGlass: number;
}

export type InjuryProneArea =
  | 'none'
  | 'knee'
  | 'ankle'
  | 'achilles'
  | 'hamstring'
  | 'back'
  | 'foot'
  | 'shoulder'
  | 'hip'
  | 'wrist'
  | 'calf'
  | 'toe'
  | 'oblique'
  | 'finger';

export interface PlayerHiddenProfile {
  durability: number; // 38..98 (비공개 · DNP-CD/투웨이 무감점)
  injuryProneArea: InjuryProneArea;
  potential: number; // 60..99 (비공개)
  workEthic: number; // 50..99 (비공개)
  peakAge: number; // 25..31 (비공개)
  declineSlope: number; // 0.7..1.5 (비공개)
  clutch: number; // 45..99 (비공개)
  tendencies: PlayerTendencies;
}

export type BadgeCategory =
  | 'shooting'
  | 'finishing'
  | 'playmaking'
  | 'defense'
  | 'physical'
  | 'rebounding';

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'hof';

export type BadgeId =
  // 슈팅 (6)
  | 'limitless_range'
  | 'set_shot_specialist'
  | 'deadeye'
  | 'shifty_shooter'
  | 'clutch_shooter'
  | 'slippery_off_ball'
  // 마무리 (6)
  | 'posterizer'
  | 'paint_prodigy'
  | 'layup_mixmaster'
  | 'physical_finisher'
  | 'aerial_wizard'
  | 'post_powerhouse'
  // 플레이메이킹 (6)
  | 'dimer'
  | 'versatile_visionary'
  | 'post_playmaker'
  | 'handles_for_days'
  | 'ankle_assassin'
  | 'bail_out'
  // 수비 (6)
  | 'paint_patroller'
  | 'on_ball_menace'
  | 'challenger'
  | 'interceptor'
  | 'glove'
  | 'pick_dodger'
  // 피지컬 (6)
  | 'lightning_launch'
  | 'strong_handle'
  | 'immovable_enforcer'
  | 'high_flying_denier'
  | 'transition_takeover'
  | 'workhorse'
  // 리바운드 (6)
  | 'rebound_chaser'
  | 'boxout_beast'
  | 'putback_boss'
  | 'break_starter'
  | 'off_glass_hunter'
  | 'pogo_stick';

export interface PlayerBadge {
  id: BadgeId;
  tier: BadgeTier;
}

export type LoadManagementPlan = 'normal' | 'rest_b2b' | 'minutes_cap' | 'rest_next';
export type InjuryRehabProtocol = 'conservative' | 'standard' | 'accelerated';

export interface PlayerInjury {
  team: string;
  injury: string;
  status: string;
  severity: 'season' | 'long' | 'managed';
  gamesOut: number;
  baseGamesOut?: number;
  occurredDate?: string;
  rehabProtocol?: InjuryRehabProtocol;
  reinjuryRiskBonus?: number;
}

export interface PlayerInjuryHistoryEntry {
  date: string;
  injury: string;
  gamesMissed: number;
  rehabProtocol: InjuryRehabProtocol;
  agingApplied?: boolean;
}

export type ContractYearStatus = 'guaranteed' | 'PO' | 'TO' | 'two_way' | 'UFA' | 'RFA';

export interface ContractYearEntry {
  seasonStartYear: number;
  seasonLabel: string; // e.g. '2026-27'
  salary: number; // 0 when UFA / RFA
  status: ContractYearStatus;
  optionDecision?: 'pending' | 'exercised' | 'declined';
}

export interface ContractHistoryEntry {
  season: string;
  date: string;
  teamAbbr: string;
  type: 'draft' | 'fa_signing' | 'rfa_match' | 'sign_and_trade' | 'trade' | 'extension' | 'option' | 'initial';
  summary: string;
  annualSalary: number;
}

/** §15 아키타입 진화 이력 1건 (시즌 종료 시 성장·쇠퇴로 전환) */
export interface ArchetypeTransition {
  season: string;
  from: string; // 이전 Primary 코드 (예: 'RP-01')
  to: string; // 새 Primary 코드 (예: 'AS-01')
  kind: 'tier_up' | 'tier_down' | 'evolve';
  reason: string;
}

/** 시즌 단위로 고정되는 공개 아키타입 상태 (Primary 100% · Secondary 50%) */
export interface PlayerArchetypeState {
  primary: string;
  secondary: string | null;
  tier: 'SS' | 'AS' | 'RP';
  since: string; // 현재 Primary 가 확정된 시즌
  history: ArchetypeTransition[];
}

/** 히든 아키타입(HD-01~14) — 스카우팅 불가 · 조건 충족 시 발동 · 누적 발동 후 공개 */
export interface PlayerHiddenArchetype {
  code: string;
  revealed: boolean;
  activations: number;
  firstActivatedDate?: string;
  revealedDate?: string;
  /** HD-14 트레이드 서지: 70% 'surge' / 30% 'slump' */
  variant?: 'surge' | 'slump';
}

/** 경기 중 히든 아키타입 효과가 실제 적용된 기록 (발동 이벤트) */
export interface HiddenArchetypeTrigger {
  playerId: string;
  playerName: string;
  teamId: string;
  code: string;
  context: string; // 예: '플레이오프', '부상 복귀', '전국 중계'
  delta: number; // 적용된 능력치 보정 (음수 = 역효과)
}

/** Phase 25 · 2023~26 CBA 선수 트레이드 제한 (Dec 15 / Jan 15 / 60일 합산 금지 / 연장 6개월) */
export interface PlayerTradeRestriction {
  kind: 'fa_dec15' | 'bird_jan15' | 'extension_6mo' | 'recent_trade_agg';
  untilDate: string; // YYYY-MM-DD (해당 날짜부터 해제)
  reason: string;
  /** true이면 단독 트레이드는 가능하고 2인 이상 연봉 합산(Aggregation)만 금지 */
  aggregationOnly?: boolean;
}

/** Phase 25 · 슈퍼맥스(DVPE) · 로즈 룰 자격 판정용 시즌 수상 이력 */
export interface PlayerAccolade {
  seasonStartYear: number;
  type: 'mvp' | 'dpoy' | 'all_nba_1' | 'all_nba_2' | 'all_nba_3' | 'roy' | 'sixth_man';
}

/** Phase 26 · NBA 트레이드 예외조항 (Traded Player Exception, 1년 유효) */
export interface TradedPlayerException {
  id: string;
  amount: number; // 현재 잔여 한도 ($)
  originalAmount: number;
  createdDate: string; // YYYY-MM-DD
  expiresDate: string; // YYYY-MM-DD (생성일 + 365일)
  createdSeasonStartYear: number;
  sourcePlayerName: string;
  note?: string;
}

/** Phase 27 · NBA 부상 예외조항 (Disabled Player Exception, 연봉 50% vs Non-Tax MLE 중 적은 금액 · 3/10 만료) */
export interface DisabledPlayerException {
  id: string;
  injuredPlayerId: string;
  injuredPlayerName: string;
  injuredPlayerSalary: number;
  amount: number;
  grantedDate: string; // YYYY-MM-DD
  expiresDate: string; // YYYY-03-10
  seasonStartYear: number;
  used: boolean;
  usedOnPlayerName?: string;
}

/** Phase 27 · NBA 10일 단기 계약 / 하드십 긴급 계약 정보 (동일 구단 최대 2회) */
export interface TenDayContractInfo {
  signedDate: string;
  expiresDate: string; // signedDate + 10일
  stintNumber: 1 | 2;
  isHardship: boolean;
  proratedSalary: number;
  gamesPlayedOnDeal: number;
}

/** Phase 29 · NBA 스트레치 프로비전 (2N+1년 다년도 분할 데드캡) */
export interface StretchedDeadCapEntry {
  id: string;
  playerId: string;
  playerName: string;
  waivedDate: string;
  startSeasonYear: number;
  endSeasonYear: number;
  annualAmount: number;
  totalRemaining: number;
  stretchYears: number;
}

/** Phase 29 · 루키 연장 포이즌 필(Poison Pill) 발신 vs 수신 연봉 매칭 불일치 */
export interface PoisonPillInfo {
  seasonStartYear: number;
  outgoingSalary: number;
  incomingSalary: number;
  extensionYears: number;
  extensionTotal: number;
}

export interface Player {
  id: string;
  name: string;
  /** Phase 42-C: 선수 등번호 (0..99 · 구단 영구결번 및 팀 내 중복 자동 충돌 방지 연동) */
  jerseyNumber?: number;
  pos: string;
  age: number;
  /** NBA 공식 연차 (Years of Service: 0 = 루키) */
  yos?: number;
  /** 드래프트 원소속 또는 루키 계약 중 이적 구단 ID (DVPE 슈퍼맥스 자격 확인용) */
  dvpeEligibleTeamId?: string | null;
  /** 시즌 어워드 수상 이력 (MVP/DPOY/All-NBA → 로즈 룰·슈퍼맥스 연동) */
  accolades?: PlayerAccolade[];
  /** 신규 FA/연장/최근 트레이드 영입에 따른 CBA 트레이드 제한 */
  tradeRestriction?: PlayerTradeRestriction;
  /** Phase 29: 명시적 트레이드 키커 % (0..15, 미지정 시 contract 문자열 TK X% 자동 파싱) */
  tradeKickerPct?: number;
  /** Phase 29: 트레이드 키커 기발동 여부 (중복 발동 방지) */
  tradeKickerTriggered?: boolean;
  /** Phase 29: 루키 스케일 연장 포이즌 필 매칭 정보 */
  poisonPill?: PoisonPillInfo | null;
  salary: number;
  contract: string;
  contractYears?: ContractYearEntry[];
  extensionSignedYear?: number;
  extensionDeclinedYear?: number;
  draft: string;
  isTwoWay: boolean;
  /** Phase 26: 투웨이 정규시즌 출전 경기 수 (상한 50경기) */
  twoWayGamesPlayed?: number;
  /** Phase 26: 1월 10일 전 비보장/부분보장 계약 여부 */
  isNonGuaranteed?: boolean;
  /** Phase 26: 1월 10일 전 웨이브 시 이미 확정된 보장 금액(미지정 시 일할 계산) */
  guaranteedAmount?: number;
  /** Phase 26: 계약 보장 마감일 (YYYY-01-10) */
  guaranteeDeadlineDate?: string;
  /** Phase 27: 10일 단기 계약 / 하드십 긴급 10일 계약 상태 */
  tenDayContract?: TenDayContractInfo | null;
  isExpiring: boolean;
  ovr: number;
  ratings: PlayerRatings;
  subRatings?: PlayerSubRatings;
  badges?: PlayerBadge[];
  hiddenProfile?: PlayerHiddenProfile;
  injury: PlayerInjury | null;
  rookieMeta?: RookieCeilingProfile;
  fatigue?: number; // 0..100
  loadManagement?: LoadManagementPlan;
  minuteCapGames?: number; // post-injury ramp-up games (<= 24 min)
  reinjuryRiskGames?: number; // remaining games with elevated reinjury risk after recovery
  reinjuryRiskPenalty?: number; // percentage risk bonus (e.g. +18 for accelerated rehab)
  seasonTrainingOvrGains?: number; // OVR gains accrued from in-season training slots this season
  lastPlayedDate?: string;
  injuryHistory?: PlayerInjuryHistoryEntry[];
  contractHistory?: ContractHistoryEntry[];
  morale?: number; // 0..100
  roleSatisfaction?: 'thrilled' | 'happy' | 'neutral' | 'unhappy' | 'trade_request';
  roleExpectation?: 'franchise' | 'starter' | 'sixth_man' | 'rotation' | 'prospect';
  /** Phase 32 P1-4: FA 협상 시 체결한 역할 약속(주전/식스맨/로테이션/멘토) 및 시즌 중 이행 감사 추적 */
  rolePromise?: PlayerRolePromise;
  lastMeetingDate?: string;
  archetypeState?: PlayerArchetypeState;
  hiddenArchetypes?: PlayerHiddenArchetype[];
  gLeagueAssigned?: boolean;
  gLeagueAdaptationGames?: number; // 3..0 post-recall adaptation games (§33)
  gLeagueStats?: {
    gp: number;
    ppg: number;
    rpg: number;
    apg: number;
    fgPct: number;
    nbaAdjPpg: number; // 0.6x G-League Adj. (§33)
  };
}

export type RolePromiseStatus = 'fulfilled' | 'borderline' | 'breached';

export interface PlayerRolePromise {
  role: FaRolePromise;
  promisedSeason: number;
  promisedDate: string;
  resolvedDate?: string;
  resolutionNote?: string;
}

export interface RolePromiseAuditItem {
  playerId: string;
  playerName: string;
  pos: string;
  ovr: number;
  salary: number;
  promisedRole: FaRolePromise;
  promisedLabel: string;
  targetMpgLabel: string;
  actualGp: number;
  actualMpg: number;
  actualStarts: number;
  startsPct: number;
  isCurrentStarter: boolean;
  status: RolePromiseStatus;
  statusLabel: string;
  moraleImpact: number;
  tradeRequestRiskPct: number;
  summaryNote: string;
  isExplicitFaPromise: boolean;
  resolvedDate?: string;
  resolutionNote?: string;
}

export type BirdRightsType = 'full_bird' | 'early_bird' | 'non_bird' | 'none';
export type FaExceptionType =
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
  subRatings?: PlayerSubRatings;
  badges?: PlayerBadge[];
  hiddenProfile?: PlayerHiddenProfile;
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
  archetypeState?: PlayerArchetypeState;
  hiddenArchetypes?: PlayerHiddenArchetype[];
  yos?: number;
  accolades?: PlayerAccolade[];
  dvpeEligibleTeamId?: string | null;
}

export interface TeamGM {
  name: string;
  direction: string;
  financeStyle: string;
  tradeStance: string;
}

export interface TeamCoach {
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

export interface OwnerBudgetApprovalRecord {
  seasonStartYear: number;
  approvedCeiling: number;
  secondApronApproved: boolean;
  approvedDate: string;
  note: string;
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
  /** Phase 30: 구단주 사치세·2nd Apron 예산 승인 게이트 이력 */
  budgetApproval?: OwnerBudgetApprovalRecord | null;
  budgetRequestsUsed?: number;
}

/** Phase 25 · 2028+ 구조화된 드래프트 픽 보호 유형 */
export type PickProtectionType = 'unprotected' | 'top4' | 'top10' | 'lottery';

export interface StructuredPickObligation {
  id: string;
  kind: 'conveyance' | 'swap';
  year: number;
  round: '1R' | '2R';
  /** 원래 픽 순위를 생산하는 팀 (성적 기반 순위 산정 팀) */
  originTeamId: string;
  /** 픽 또는 스왑 권리를 수령하는 팀 */
  recipientTeamId: string;
  /** 보호 조건 (conveyance일 때 1..N 이내면 원소속 유지 후 이월) */
  protection: PickProtectionType;
  /** 보호 발동 시 이월 대상 연도 */
  rolloverToYear?: number;
  /** 보호 발동 시 이월 조건 (다음 해 보호 완화 또는 2라운드 전환) */
  rolloverProtection?: PickProtectionType | 'convert_2r';
  createdDate?: string;
  note?: string;
}

/** Phase 25 · 구단별 사치세·2nd Apron 누적 이력 (리피터 사치세 & 7년 뒤 1R 픽 동결/30순위 강등) */
export interface TeamCbaHistory {
  /** 사치세(Luxury Tax)를 납부한 시즌 시작 연도 (최근 4년 중 3회 이상 → 리피터 세율) */
  taxpayerSeasons: number[];
  /** 2nd Apron을 초과 마감한 시즌 시작 연도 */
  secondApronSeasons: number[];
  /** 2nd Apron 제재로 동결/강등 추적 중인 자팀 1라운드 픽 */
  frozenFirstRoundPicks?: {
    year: number;
    frozenAtSeason: number;
    movedToEndOfFirstRound: boolean;
  }[];
}

export interface TeamPicks {
  firstRound: Record<string, string>;
  secondRound: Record<string, string>;
  /** Phase 25: 이 팀이 원래 생산(origin)하는 구조화된 보호 픽·스왑 의무 목록 */
  obligations?: StructuredPickObligation[];
}

export type OffensiveSchemeId =
  | 'balanced'
  | 'pace_space'
  | 'motion'
  | 'paint_attack'
  | 'iso_ball'
  | 'pick_and_roll'
  | 'triangle';

export type DefensiveSchemeId =
  | 'man'
  | 'switch_all'
  | 'drop'
  | 'press'
  | 'zone_23'
  | 'blitz_pnr';

export type HalftimeAdjustmentId =
  | 'counter_defense'
  | 'lockdown_adjust'
  | 'pace_stamina_manage'
  | 'attack_mismatch';

export interface VenueAltitudeContext {
  city: string;
  arenaName: string;
  homeAbbr: string;
  elevationM: number;
  isHighAltitude: boolean;
  awayQ4PenaltyPct: number; // e.g., 8 for DEN, 3 for UTA
  awayStrengthPenalty: number; // matchEngine strength delta applied to away team
  awayStaminaMult: number; // live stamina drain multiplier for away team (1.18 DEN, 1.09 UTA)
  note: string;
}

export interface TeamTactics {
  offense: OffensiveSchemeId;
  defense: DefensiveSchemeId;
  pace: 'slow' | 'normal' | 'fast';
}

export interface Team {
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
  /** Phase 25: 구단별 사치세/2nd Apron 누적 이력 */
  cbaHistory?: TeamCbaHistory;
  /** Phase 26: 보유 트레이드 예외조항(TPE · 1년 유효) */
  tradeExceptions?: TradedPlayerException[];
  /** Phase 27: 보유 부상 예외조항(DPE · 3월 10일 만료 · 시즌당 최대 1건) */
  disabledPlayerException?: DisabledPlayerException | null;
  /** Phase 27: 시즌 내 선수별 10일 계약 체결 차수 기록 (동일 선수 최대 2회 상한) */
  tenDayHistory?: Record<string, number>;
  /** Phase 29: 스트레치 프로비전 다년도 분할 데드캡 목록 */
  stretchedDeadCap?: StretchedDeadCapEntry[];
  /** Phase 29: 시즌 누적 트레이드 현금 송출액 (한도 cba.tradeCashLimit · 2nd Apron 금지) */
  tradeCashSent?: number;
  /** Phase 29: 시즌 누적 트레이드 현금 수령액 */
  tradeCashReceived?: number;
  /** Phase 32 P1-2: 해외 드래프트-앤-스태시(Draft-and-Stash) 보유 권리 목록 */
  stashedRights?: StashedProspectRight[];
  /** Phase 38-B: 트레이닝 캠프·멘토링 5인 주전 라인업 케미스트리 NetRtg 보너스 (-1.5..+4.8) */
  campChemistryNetRtgBonus?: number;
}

export interface StashedProspectRight {
  id: string;
  player: Player;
  draftYear: number;
  pickNumber: number;
  round: 1 | 2;
  overseasLeague: string;
  buyoutCost: number;
  seasonsStashed: number;
  initialOvr: number;
  overseasNote: string;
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

export interface DraftProspect {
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
  /** Phase 22 드래프트 아키타입 템플릿 코드 (예: 'SS-08') — 스타일 예측일 뿐 성공 보장 아님 */
  archetypeCode?: string;
  subRatings?: PlayerSubRatings;
  badges?: PlayerBadge[];
  /** 비공개: 진짜 잠재력(potential)은 스카우팅 예상치(prospect.potential)와 다를 수 있음 (붐/버스트) */
  hiddenProfile?: PlayerHiddenProfile;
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

export type DraftContractType = 'rookie_scale_1r' | 'second_round_std' | 'two_way' | 'draft_and_stash';

export interface DraftPickSlot {
  pickNumber: number; // 1..60
  round: 1 | 2;
  originalTeamId: string;
  ownerTeamId: string;
  viaNote?: string;
}

export interface DraftSelection {
  pickNumber: number;
  round: 1 | 2;
  teamId: string;
  originalTeamId: string;
  prospect: DraftProspect;
  salary: number;
  contractType: DraftContractType;
}

export interface DraftFuturePickItem {
  year: string;
  round: '1R' | '2R';
  desc: string;
  /** Phase 27: 드래프트 나이트 미래 1R 보호 조건 (생략 시 비보호) */
  protection?: PickProtectionType;
  /** Phase 27: true이면 미래 1R 스왑 권리 (스텝이언 룰 비위반) */
  isSwap?: boolean;
}

export interface DraftTradeOffer {
  id: string;
  pickNumber: number; // user's on-the-clock pick number
  proposingTeamId: string;
  proposingTeamAbbr: string;
  proposingGmName: string;
  targetPickOffered: number; // AI's later current-year pick offered in return
  extraPickNumbers: number[]; // additional current-year picks offered by AI
  extraFuturePicks: DraftFuturePickItem[];
  extraPlayerIds: string[];
  pitch: string;
  valueRatio: number;
  /** Phase 27: 보호 조건 역제안 1회 사용 여부 */
  countered?: boolean;
  /** Phase 37-A: 드래프트 나이트 라이브 긴급 전화 연출 필드 */
  targetProspectName?: string;
  targetProspectPos?: string;
  urgencyQuote?: string;
}

export interface DraftNightTradeProposal {
  partnerTeamId: string;
  userGivePickNumbers: number[];
  partnerGivePickNumbers: number[];
  userGiveFuturePicks: DraftFuturePickItem[];
  partnerGiveFuturePicks: DraftFuturePickItem[];
  userGivePlayerIds: string[];
  partnerGivePlayerIds: string[];
  /** Phase 37-A: 드래프트 당일 트레이드 현금 송출 (CBA 연간 한도 $8.495M · 2nd Apron 금지) */
  userSendCashUsd?: number;
  partnerSendCashUsd?: number;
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
  interestScore: number;
  /** Phase 32 P1-4: FA 협상 시 약속한 역할 */
  rolePromise?: FaRolePromise;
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
  sendPicks: { year: string; round: '1R' | '2R'; desc: string }[];
}

export interface CompletedFaSigning {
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

export type FaRolePromise = 'starter' | 'sixth_man' | 'rotation' | 'mentor';

export interface FaNegotiationOfferDraft {
  years: number;
  firstYearSalary: number;
  option: ContractOptionType;
  hasNtc: boolean;
  rolePromise: FaRolePromise;
  exceptionUsed: FaExceptionType;
}

export interface FaNegotiationTurn {
  round: number;
  offer: FaNegotiationOfferDraft;
  interestScore: number;
  patienceAfter: number;
  status: 'accepted' | 'counter' | 'walked_away';
  agentMessage: string;
  counterProposal?: {
    years: number;
    firstYearSalary: number;
    option: ContractOptionType;
    rolePromise: FaRolePromise;
  };
  breakdown: {
    money: number;
    years: number;
    option: number;
    role: number;
    team: number;
  };
}

export interface FaNegotiationSession {
  faId: string;
  faName: string;
  round: number;
  maxRounds: number;
  patience: number; // 0..100
  status: 'active' | 'agreed' | 'walked_away';
  turns: FaNegotiationTurn[];
  agreedOffer?: FaNegotiationOfferDraft;
  cooldownUntilDate?: string;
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
  /** Phase 30: 다중 라운드 대화형 FA 협상 세션 (faId -> session) */
  negotiations?: Record<string, FaNegotiationSession>;
}

export type PreFaDecisionAction = 'keep' | 'decline_qo' | 'renounce';
export type PreFaDecisionMap = Record<string, PreFaDecisionAction>;

export interface DraftNightTradeTickerEntry {
  id: string;
  pickNumber: number;
  headline: string;
  fromTeamId: string;
  fromTeamAbbr: string;
  toTeamId: string;
  toTeamAbbr: string;
  details: string;
  isAiOnly: boolean;
}

export interface LotteryBoardEntry {
  seed: number;
  finalPick: number;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  wins: number;
  losses: number;
  oddsPct: number;
  source: 'non_playoff' | 'playin_loser';
  playInExitNote?: string;
  movedUp: number;
}

export interface OffseasonState {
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
  /** Phase 25: 로터리 당일 픽 보호 발동/이월·스왑 행사·2nd Apron #30 강등 내역 */
  pickResolutionLogs?: string[];
  /** Phase 25: 보호 발동으로 차기 연도로 이월된 신규 픽 의무 (스토어 팀 데이터에 반영) */
  rolloverObligations?: StructuredPickObligation[];
  /** Phase 28: 드래프트 당일 실시간 픽 트레이드(AI-to-AI 포함) 속보 티커 */
  draftNightTrades?: DraftNightTradeTickerEntry[];
  /** Phase 29: 플레이인 탈락 4구단 편입 반영 공식 로터리 보드 (#1~#14) */
  lotteryBoard?: LotteryBoardEntry[];
  /** Phase 29: 플레이인 탈락팀(#11~#14) Top 4 역전 당첨 내러티브 알림 */
  playInLotteryMiracleNote?: string | null;
  /** Phase 32 P1-2: 라스베이거스 서머리그 미니 대회 결과 */
  summerLeague?: SummerLeagueState | null;
  /** Phase 32 P1-2: 유저 구단 1R 지명 루키 스케일(80~120% · 2+2 TO) 계약 협상 대기열 */
  pendingRookieScaleDeals?: RookieScaleContractOffer[];
}

export interface RookieScaleContractOffer {
  playerId: string;
  playerName: string;
  pos: string;
  pickNumber: number;
  draftYear: number;
  scale100Salary: number;
  scalePct: number; // 80..120
  firstYearSalary: number;
  totalFourYearValue: number;
  status: 'pending' | 'signed';
  agentNote?: string;
}

export interface SummerLeagueTeamStanding {
  teamId: string;
  teamAbbr: string;
  teamName: string;
  wins: number;
  losses: number;
  pointDiff: number;
  isChampion?: boolean;
}

export interface SummerLeaguePlayerStat {
  playerId: string;
  name: string;
  pos: string;
  teamId: string;
  teamAbbr: string;
  pickNumber?: number;
  gp: number;
  ppg: number;
  rpg: number;
  apg: number;
  spg: number;
  bpg: number;
  fgPct: number;
  tpPct: number;
  slScore: number;
  stockTag: 'riser' | 'steady' | 'faller';
}

export interface SummerLeagueRookieReport {
  playerId: string;
  name: string;
  pos: string;
  pickNumber: number;
  ppg: number;
  rpg: number;
  apg: number;
  fgPct: number;
  stockTag: 'riser' | 'steady' | 'faller';
  scoutingVerdict: string;
  ceilingRefinement: string;
}

export interface SummerLeagueState {
  draftYear: number;
  completed: boolean;
  championTeamId: string;
  championTeamAbbr: string;
  mvpPlayerId: string;
  mvpName: string;
  mvpTeamId: string;
  mvpStatLine: string;
  standings: SummerLeagueTeamStanding[];
  playerLeaders: SummerLeaguePlayerStat[];
  userRookieReports: SummerLeagueRookieReport[];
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
  /** Phase 31 P0-3: 정밀 박스스코어 (선발/파울/턴오버/득실마진/파울트러블/가비지타임) */
  isStarter?: boolean;
  pf?: number;
  tov?: number;
  plusMinus?: number;
  foulTrouble?: boolean;
  fouledOut?: boolean;
  garbageTime?: boolean;
}

export interface GameResult {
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
  /** 이 경기에서 실제로 효과가 적용된 히든 아키타입 발동 기록 */
  hiddenTriggers?: HiddenArchetypeTrigger[];
  /** Phase 31: 20점차 이상 가비지타임 발동 여부 */
  garbageTimeTriggered?: boolean;
  /** Phase 31: 고지대 원정(DEN/UTA) 피로 영향 요약 */
  altitudeImpact?: VenueAltitudeContext;
  /** Phase 31: 7×6 전술 스킴 상성 요약 */
  tacticalMatchupSummary?: {
    homeOffense: OffensiveSchemeId;
    homeDefense: DefensiveSchemeId;
    awayOffense: OffensiveSchemeId;
    awayDefense: DefensiveSchemeId;
    homeOffEdge: number;
    awayOffEdge: number;
    homeNote: string;
    awayNote: string;
  };
  /** Phase 31: 하프타임 전술 조정 요약 */
  halftimeAdjustmentSummary?: {
    homeApplied: boolean;
    awayApplied: boolean;
    homeNote: string;
    awayNote: string;
  };
}

export type LiveFoulStrategy = 'normal' | 'protect_lead' | 'clutch_hero' | 'intentional_foul';

export type LiveShotZone = 'rim' | 'mid' | 'corner3' | 'wing3';

export interface LivePossessionStats {
  homePoss: number;
  awayPoss: number;
  homePaintPts: number;
  awayPaintPts: number;
  homeThreePts: number;
  awayThreePts: number;
  homeTov: number;
  awayTov: number;
}

export interface LiveCourtAction {
  offTeamId: string;
  shooterId: string;
  shooterName: string;
  passerId?: string | null;
  passerName?: string | null;
  defenderId?: string | null;
  defenderName?: string | null;
  doubleTeamed?: boolean;
  x: number;
  y: number;
  made: boolean;
  points?: 0 | 1 | 2 | 3;
  kind: 'shot' | 'turnover' | 'steal' | 'block' | 'ft';
  zone?: LiveShotZone;
  label: string;
}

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
  zone?: LiveShotZone;
  assistedById?: string;
  assistedByName?: string;
  doubleTeamed?: boolean;
}

export interface LivePlayEvent {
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
  isStarter?: boolean;
  plusMinus?: number;
  live2k?: {
    threeBonus: number;
    rimBonus: number;
    midBonus: number;
    defBonus: number;
    clutchBonus: number;
    shotThree: number;
    shotRim: number;
    freeThrow: number;
    /** Phase 22: 아키타입(P100%/S50%) 슛 점유 배수 증감 */
    archUsage?: number;
    /** Phase 22: 아키타입 3점 선택 비중 증감 */
    archThree?: number;
    /** Phase 22: 아키타입 림 어택 비중 증감 */
    archRim?: number;
    /** Phase 22: 아키타입 야투/3점 성공률 가산 */
    archFgPct?: number;
    archThreePct?: number;
    /** Phase 22: 아키타입 + HD 클러치 성공률 가산 */
    archClutch?: number;
    /** Phase 22: HD 경기 컨텍스트 효과(성공률 가산, 공개 여부와 무관하게 내부 적용) */
    hdMake?: number;
  };
}

export interface LiveHalftimeState {
  available: boolean;
  userApplied: boolean;
  userChoiceId?: HalftimeAdjustmentId;
  userNote?: string;
  aiApplied: boolean;
  aiChoiceId?: HalftimeAdjustmentId;
  aiNote?: string;
  homeSecondHalfOffBonus: number;
  homeSecondHalfDefBonus: number;
  awaySecondHalfOffBonus: number;
  awaySecondHalfDefBonus: number;
}

export interface LiveMatchState {
  mode: 'schedule' | 'playoff';
  /** Phase 22: 이 경기에서 발동된 히든 아키타입 기록 (결과 커밋 시 누적) */
  hiddenTriggers?: HiddenArchetypeTrigger[];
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
    autoRotate: boolean; // coach auto-manages user subs by stamina/fouls when true
    doubleTeamTargetId?: string | null; // opponent player to blitz/double-team
    matchupDefenderId?: string | null; // dedicated user defender assigned to target
    liveAdjustment?: PlayoffAdjustmentId; // real-time 5 tactical adjustments
    aiAdjustment?: PlayoffAdjustmentId; // opponent AI coach's active adjustment
    /** Phase 36-C: 플레이오프 7전 4선승제 워룸 양방향 연동 상태 */
    starCoverage?: PlayoffStarCoverage;
    smallBallClutch?: boolean;
    warRoomOffBonus?: number;
    warRoomDefBonus?: number;
    seriesMomentum?: number;
    userSeriesFatigue?: number;
    oppSeriesFatigue?: number;
    briefingNote?: string;
  };
  homePlayers: LivePlayerState[];
  awayPlayers: LivePlayerState[];
  plays: LivePlayEvent[];
  shots: LiveShotPoint[];
  winProbTimeline: { step: number; quarter: number; clock: string; homePct: number }[];
  possessionStats?: LivePossessionStats;
  lastAction?: LiveCourtAction | null;
  /** Phase 31: 원정 고지대(DEN/UTA) 컨텍스트 */
  altitudeContext?: VenueAltitudeContext;
  /** Phase 31: 하프타임 전술 조정 상태 */
  halftimeAdjustment?: LiveHalftimeState;
  /** Phase 31: 20점차 이상 가비지타임 활성 여부 */
  garbageTimeActive?: boolean;
  /** Phase 31: 홈/원정 감독 레이팅 (하프타임 조정 성공률 산출용) */
  homeCoachRating?: number;
  awayCoachRating?: number;
  status: 'pregame' | 'playing' | 'timeout' | 'quarter_break' | 'finished';
  overtime: boolean;
  committed: boolean;
}

export interface PlayerSeasonStats {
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
  /** Phase 25 · CBA 65경기 규정: 20분 이상 출전 경기 수 */
  games20PlusMin?: number;
  /** Phase 25 · CBA 65경기 규정: 15~19분 출전 경기 수 (최대 2경기 인정) */
  games15to19Min?: number;
  /** Phase 32: 정밀 박스스코어 누적 (턴오버 · 파울 · 득실마진 · 선발 출전) */
  tov?: number;
  pf?: number;
  plusMinus?: number;
  starts?: number;
}

export type PlayoffAdjustmentId =
  | 'balanced_default'
  | 'double_star'
  | 'small_ball_switch'
  | 'run_off_3pt'
  | 'attack_paint';

export type PlayoffStarCoverage =
  | 'balanced'
  | 'face_guard'
  | 'blitz_double'
  | 'drop_coverage';

export interface PlayoffGameTacticalLogEntry {
  gameNumber: number;
  date: string;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number;
  awayScore: number;
  winnerId: string;
  highAdjustment: PlayoffAdjustmentId;
  lowAdjustment: PlayoffAdjustmentId;
  highStarCoverage: PlayoffStarCoverage;
  lowStarCoverage: PlayoffStarCoverage;
  highSmallBallClutch?: boolean;
  lowSmallBallClutch?: boolean;
  counterVerdict: string;
  highAdaptationDelta: number;
  lowAdaptationDelta: number;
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
  highAdjustment?: PlayoffAdjustmentId;
  lowAdjustment?: PlayoffAdjustmentId;
  /** Phase 35-B: 에이스 전담 수비 커버리지 & 스몰볼 클러치 전환 */
  highStarCoverage?: PlayoffStarCoverage;
  lowStarCoverage?: PlayoffStarCoverage;
  highSmallBallClutch?: boolean;
  lowSmallBallClutch?: boolean;
  /** Phase 35-B: 경기별 시리즈 누적 피로도 (0..100) 및 모멘텀 (-100..+100, 양수=상위시드 우세) */
  highSeriesFatigue?: number;
  lowSeriesFatigue?: number;
  momentum?: number;
  /** Phase 35-B: 경기별 전술 카운터 히스토리 (G1~G7) */
  gameHistory?: PlayoffGameTacticalLogEntry[];
  /** Phase 35-B: 경기 전 라커룸 전술 브리핑 면담 부스트 */
  userBriefingBoost?: {
    gameNumber: number;
    offBonus: number;
    defBonus: number;
    moraleBoost: number;
    note: string;
  };
  /** 시리즈 누적 히든 아키타입 발동 기록 (스토어가 신규분만 반영) */
  hiddenTriggers?: HiddenArchetypeTrigger[];
}

export interface PlayerPlayoffStats {
  playerId: string;
  name: string;
  pos: string;
  teamId: string;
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
  games40Plus: number;
  finalsGp: number;
  finalsPts: number;
  finals40Plus: number;
}

export interface PlayoffState {
  stage: 'playin_1' | 'playin_2' | 'r1' | 'r2' | 'cf' | 'finals' | 'complete';
  eastSeeds: string[]; // 1..10
  westSeeds: string[]; // 1..10
  series: PlayoffSeries[];
  championId: string | null;
  finalsMvp: { name: string; teamId: string; ppg: number; rpg: number; apg: number } | null;
  /** Phase 45: 현재 시즌 공식 플레이오프(1R~Finals, 플레이인 제외) 선수별 실시간 누적 스탯 */
  playerStats?: Record<string, PlayerPlayoffStats>;
  /** Phase 45: 단일 경기/라이브/라운드 일괄 진행 간 이중 집계 방지용 경기 ID 목록 */
  processedGameIds?: string[];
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
  year: string;
  round: '1R' | '2R';
  desc: string;
  fromTeamId: string;
  toTeamId: string;
  /** Phase 25: 1라운드 픽 보호 설정 (생략 시 비보호) */
  protection?: PickProtectionType;
  /** Phase 25: true이면 픽 완전 양도가 아닌 '더 유리한 픽 스왑 권리' 부여 (스텝이언 룰 비위반) */
  isSwap?: boolean;
}

/** Phase 29 · 트레이드 현금(Cash Considerations) 송출 항목 */
export interface TradeCashTransfer {
  fromTeamId: string;
  toTeamId: string;
  amount: number; // $ (연봉 매칭 비포함 · 시즌 한도 cba.tradeCashLimit · 2nd Apron 금지)
}

export interface MultiTeamTradeProposal {
  teamIds: string[]; // 2 or 3 distinct team IDs
  playerTransfers: TradePlayerTransfer[];
  pickTransfers: TradePickTransfer[];
  /** Phase 29: 트레이드 현금(Cash Considerations) 송출 내역 */
  cashTransfers?: TradeCashTransfer[];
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
  teamId: string;
  receivedPlayers: string[];
  receivedPicks: string[];
  receivedCash?: number;
  sentCash?: number;
}

export interface LeagueTradeRecord {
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
  /** Phase 25: 20분+ 출전 인정 경기 수 (15~19분 최대 2경기 포함) */
  qualifyingGames?: number;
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
  /** Phase 25: 65경기(20분+) 기준 경기 수 (시즌 중 비례 환산 포함) */
  minQualifyingGames?: number;
  /** Phase 25: 65경기×20분 규정 미달로 MVP/All-NBA에서 제외된 주요 스타 목록 */
  ineligibleStars?: AwardWinner[];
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

export interface SeasonHistoryRecord {
  season: string;
  seasonStartYear: number;
  championId: string | null;
  championName: string;
  runnerUpId: string | null;
  runnerUpName: string;
  finalsMvp: { name: string; teamId: string; ppg: number; rpg: number; apg: number } | null;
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
  /** Phase 45: 플레이오프 공식 통산 누적 스탯 (1R~Finals, 플레이인 제외) */
  poGp?: number;
  poPts?: number;
  poReb?: number;
  poAst?: number;
  poStl?: number;
  poBlk?: number;
  poTpm?: number;
  po40PtGames?: number;
  finals40PtGames?: number;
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

export interface RookieCeilingProfile {
  draftYear: number;
  draftPick: number;
  yearsPro: number; // 0 = rookie, 1 = 2nd year, 2+ = 3rd year+
  trueCeiling: number; // hidden true ceiling used for multi-year growth
  initialEstimate: string;
  currentEstimate: string;
  trajectoryNote: string;
  confidenceStage: '초기 윤곽 (1년차)' | '성장 곡선 확인 (2년차)' | '실링 윤곽 확정 (3년차+)';
  /** Phase 23: 지명 당시 공개 OVR (붐/버스트 회고용 · 공개 정보) */
  draftOvr?: number;
  /** Phase 23: 지명 당시 예상 스타일(드래프트 템플릿 코드 · 공개 정보, 성공 보장 아님) */
  draftTemplate?: string;
}

export interface ScoutStaffMember {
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
}

export type ProspectMedicalSeverity = 'clean' | 'minor' | 'red_flag';

export interface ProspectMedicalReport {
  severity: ProspectMedicalSeverity;
  label: string;
  bodyPart: string;
  detail: string;
  durabilityRiskPct: number; // 8..88
  revealed: boolean;
}

export interface ProspectFogOfWarEstimate {
  confidencePct: number; // 35..96
  ovrMin: number;
  ovrMax: number;
  uncertaintyBand: number; // +/- 6 -> 4 -> 2 -> 1
  tierLabel: string;
}

export interface CombineStockMovement {
  preCombineRank: number;
  postCombineRank: number;
  rankDelta: number; // +N = Riser, -N = Faller
  tag: 'riser' | 'faller' | 'steady';
  reason: string;
}

export interface ProspectScoutReport {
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
  workoutStatus?: 'none' | 'completed' | 'declined';
  workoutDeclineReason?: string;
  workEthicGrade?: string;
  tacticalFitPct?: number;
  tacticalFitNote?: string;
  nbaComp?: string;
  combineEarly?: CombineMeasurables;
  /** Phase 30: 스카우팅 신뢰도 기반 Fog of War OVR 추정 범위 */
  fogOfWar?: ProspectFogOfWarEstimate;
  /** Phase 30: 메디컬 검진 및 레드플래그 리포트 (컴바인/워크아웃에서 해금) */
  medicalReport?: ProspectMedicalReport;
  /** Phase 30: 컴바인 실측·메디컬 반영 빅보드 급등락(Riser/Faller) */
  combineMovement?: CombineStockMovement;
}

export interface ScoutingState {
  draftYear: number;
  staff: ScoutStaffMember[];
  combineCompleted: boolean;
  combineDate: string;
  workoutsUsed: number;
  workoutsMax: number;
  reports: Record<string, ProspectScoutReport>;
  bigBoardIds: string[];
  /** Phase 30: 컴바인 빅보드 급등락 요약 */
  combineMoversSummary?: {
    riserIds: string[];
    fallerIds: string[];
    redFlagIds: string[];
  };
}

export type TradeDifficulty = 'casual' | 'realistic' | 'hardcore';
export type ScoutingSpeed = 'fast' | 'normal' | 'slow';

export interface LlmDialogueAdapterConfig {
  enabled: boolean;
  provider: 'gemini' | 'openai_compatible';
  endpoint: string;
  model: string;
}

export interface LeagueSettings {
  injuryFrequency: number; // 0.0 .. 2.0 (1.0 = realistic NBA)
  tradeDifficulty: TradeDifficulty;
  capGrowthRatePct: number; // 3 .. 10 (7 = realistic NBA)
  scoutingSpeed: ScoutingSpeed;
  aiTradesEnabled: boolean;
  enforceSecondApron: boolean;
  godMode: boolean;
  forceTrades: boolean;
  regularSeasonGames: 82 | 58 | 29;
  /** Phase 33: 반복 플레이용 단순 자동 협상 토글 (기본 OFF · 전면 대화형 강제) */
  quickAutoNegotiation?: boolean;
  /** Phase 33: 선택적 LLM 대사 어댑터 설정 (API 키는 브라우저 localStorage에만 저장) */
  llmDialogueAdapter?: LlmDialogueAdapterConfig;
}

export interface CommissionerPlayerEdit {
  name: string;
  pos: string;
  age: number;
  teamId: string;
  ovr: number;
  ratings: PlayerRatings;
  salary: number;
  contract: string;
  isExpiring: boolean;
  isTwoWay: boolean;
  hasNtc: boolean;
  fatigue: number;
  clearInjury: boolean;
  customInjury?: {
    injury: string;
    gamesOut: number;
    severity: 'season' | 'long' | 'managed';
  } | null;
  hiddenProfile?: Partial<
    Pick<
      PlayerHiddenProfile,
      'durability' | 'injuryProneArea' | 'potential' | 'workEthic' | 'peakAge' | 'declineSlope' | 'clutch'
    >
  >;
}

export interface CustomProspectDraftInput {
  name: string;
  pos: string;
  age: number;
  origin: string;
  measurements: string;
  archetype: string;
  potentialLabel: string;
  summary: string;
  ovr: number;
  potential: number;
  ratings: PlayerRatings;
  destination: 'draft_class' | 'team_roster' | 'free_agents';
  targetTeamId?: string;
  targetDraftRank?: number;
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
  /** Phase 32: 정밀 누적 기반 TOV/G · PF/G · +/-/G · AST/TOV · 선발(GS) */
  tpg: number;
  fpg: number;
  plusMinusAvg: number;
  astToTov: number;
  starts: number;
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
  id: string;
  date: string;
  urgency: 'breaking' | 'hot' | 'buzz';
  reporter: string;
  headline: string;
  detail: string;
  involvedTeams: string[];
}

export type MarketShiftType = 'fire_sale' | 'injury_retool' | 'seller_pivot' | 'buyer_surge';

export interface MarketShiftEvent {
  id: string;
  date: string;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  gmName: string;
  type: MarketShiftType;
  prevStance: 'Buyer' | 'Seller' | 'Watcher';
  newStance: 'Buyer' | 'Seller' | 'Watcher';
  triggerReason: string;
  headline: string;
  featuredPlayers: {
    playerId: string;
    name: string;
    pos: string;
    ovr: number;
    salary: number;
  }[];
  discountPct: number;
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
  lastKnownStances?: Record<string, 'Buyer' | 'Seller' | 'Watcher'>;
  marketShifts?: MarketShiftEvent[];
  fireSaleTeamIds?: string[];
  /** Phase 26: 1월 10일 비보장 계약 보장 마감 예고/확정 처리 플래그 */
  jan10NoticeSent?: boolean;
  jan10LockedDone?: boolean;
}

export interface ExpansionFranchiseBlueprint {
  id: string;
  abbr: string;
  name: string;
  city: string;
  nickname: string;
  conference: 'East' | 'West';
  division: string;
  colors: {
    primary: string;
    secondary: string;
  };
  arena: string;
  marketLabel: string;
  gmName: string;
  coachName: string;
  description: string;
  isPreset?: boolean;
}

export interface LeagueRealignmentMove {
  teamId: string;
  teamAbbr: string;
  teamName: string;
  fromConference: 'East' | 'West';
  toConference: 'East' | 'West';
  fromDivision: string;
  toDivision: string;
}

export interface ExpansionDraftPick {
  pickNumber: number;
  round: number;
  expansionTeamId: string;
  expansionTeamAbbr: string;
  fromTeamId: string;
  fromTeamAbbr: string;
  playerId: string;
  playerName: string;
  pos: string;
  age: number;
  ovr: number;
  salary: number;
}

export interface ExpansionDraftState {
  stage: 'protect' | 'draft' | 'complete';
  newFranchises: ExpansionFranchiseBlueprint[];
  realignmentMoves: LeagueRealignmentMove[];
  takeOverTeamId: string | null;
  protectionLists: Record<string, string[]>;
  maxProtectedPerTeam: number;
  picksPerExpansionTeam: number;
  maxLossesPerExistingTeam: number;
  draftOrder: string[];
  currentPickIdx: number;
  selections: ExpansionDraftPick[];
  lossesByTeamId: Record<string, number>;
}

export type ContractionMode = 'dispersal_draft' | 'fa_release';

export interface ContractionSummary {
  removedTeamIds: string[];
  removedTeamNames: string[];
  mode: ContractionMode;
  movedPlayersCount: number;
  realignmentMoves: LeagueRealignmentMove[];
  dispersalPicks: {
    toTeamId: string;
    toTeamAbbr: string;
    fromTeamAbbr: string;
    playerName: string;
    pos: string;
    ovr: number;
  }[];
}

export interface BusinessDealOption {
  id: string;
  category: 'tv' | 'sponsor';
  partnerName: string;
  tierLabel: string;
  annualValue: number;
  years: number;
  winBonusPerWin: number;
  minFanSatisfaction?: number;
  description: string;
}

export interface MonthlyCashFlowItem {
  month: string; // '10월', '11월', ...
  ticketAndConcession: number;
  tvAndSponsor: number;
  merchRevenue: number;
  payrollExpense: number;
  luxuryTaxExpense: number;
  operatingExpense: number;
  netProfit: number;
}

export interface TeamBusinessState {
  teamId: string;
  arenaName: string;
  arenaCapacity: number;
  marketTier: 'mega' | 'large' | 'mid' | 'small';
  marketLabel: string;
  marketMultiplier: number;
  generalTicketPrice: number; // $45..$220
  vipTicketPrice: number; // $250..$1200
  arenaLevel: number; // 1..5
  trainingFacilityLevel: number; // 1..5
  merchFacilityLevel: number; // 1..5
  cashReserve: number; // available operating cash for facility upgrades
  seasonTicketRevenueYtd: number;
  seasonHomeGamesHosted: number;
  fanSatisfaction: number; // 0..100
  activeTvDeal: BusinessDealOption;
  activeSponsorDeal: BusinessDealOption;
  availableTvOffers: BusinessDealOption[];
  availableSponsorOffers: BusinessDealOption[];
  upgradeHistory: {
    date: string;
    label: string;
    cost: number;
  }[];
}

export type ExtensionKind = 'rookie_max' | 'veteran_max' | 'veteran_std';

export interface ExtensionOfferInput {
  years: number; // 2..5
  firstYearSalary: number;
  option: ContractOptionType; // 'none' | 'PO' | 'TO'
  hasNtc: boolean;
}

export type AgingArchetype =
  | 'skill_shooter'
  | 'iq_playmaker'
  | 'rim_anchor'
  | 'athletic_slasher'
  | 'balanced_two_way';

export interface PlayerProgressionChange {
  playerId: string;
  name: string;
  teamId: string;
  teamAbbr: string;
  pos: string;
  age: number;
  prevOvr: number;
  nextOvr: number;
  delta: number;
  reasonLabel: string;
  ratingDiffSummary?: string;
  agingArchetype?: AgingArchetype;
  badgeChanges?: string[];
  /** §15 아키타입 진화 (예: 'RP-01 3&D 스페셜리스트 → AS-01 엘리트 3&D 윙 · 성장 승격') */
  archetypeChange?: string;
}

export interface PreseasonProgressionReport {
  season: string;
  userTeamId: string;
  userChanges: PlayerProgressionChange[];
  leagueTopRisers: PlayerProgressionChange[];
  leagueTopDecliners: PlayerProgressionChange[];
  retiredNames: string[];
  trainingFacilityLevel: number;
  dismissed?: boolean;
}

export interface GmJobOffer {
  id: string;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  conference: 'East' | 'West';
  colors: { primary: string; secondary: string };
  teamOvr: number;
  projectedCapSpace: number;
  firstRoundPicksCount: number;
  ownerArchetype: OwnerArchetype;
  ownerTitle: string;
  annualSalary: number;
  contractYears: number;
  tierLabel: string;
  pitch: string;
}

export interface GmCareerSeasonRecord {
  season: string;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  wins: number;
  losses: number;
  playoffResultLabel: string;
  overallGrade: 'S' | 'A' | 'B' | 'C' | 'F';
  businessGrade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'D';
  netProfit: number;
  gmTrustEnd: number;
  championship: boolean;
  fired: boolean;
}

export interface SeasonEndCareerReview {
  season: string;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  wins: number;
  losses: number;
  playoffResultLabel: string;
  goalsAchieved: number;
  goalsTotal: number;
  businessGrade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'D';
  projectedNetProfit: number;
  overallGrade: 'S' | 'A' | 'B' | 'C' | 'F';
  trustBefore: number;
  trustAfter: number;
  trustDelta: number;
  gmSalaryBefore: number;
  gmSalaryOffered: number;
  renewalYearsOffered: number;
  verdict: 'extended' | 'retained' | 'hot_seat' | 'fired';
  verdictTitle: string;
  ownerQuote: string;
  jobOffers: GmJobOffer[];
  resolved: boolean;
}

export interface GmCareerState {
  gmSalary: number;
  gmReputation: number; // 0..100
  totalWins: number;
  totalLosses: number;
  championships: number;
  playoffAppearances: number;
  seasonsCompleted: number;
  history: GmCareerSeasonRecord[];
  pendingReview: SeasonEndCareerReview | null;
}

export type LeagueRecordKey =
  | 'single_game_pts'
  | 'single_game_reb'
  | 'single_game_ast'
  | 'single_game_3pm'
  | 'single_game_blk'
  | 'single_game_stl'
  | 'playoff_game_pts'
  | 'team_season_wins';

export interface LeagueRecordEntry {
  key: LeagueRecordKey;
  title: string;
  category: 'single_game' | 'playoff' | 'team_season';
  value: number;
  unitLabel: string;
  holderName: string;
  teamAbbr: string;
  opponentAbbr?: string;
  date: string;
  season: string;
  isUserEraRecord: boolean; // true if broken during user's live simulation
}

export interface RetiredJerseyEntry {
  id: string;
  teamId: string;
  teamAbbr: string;
  jerseyNumber: number;
  playerName: string;
  playerId?: string;
  retiredSeason: string;
  honorsLabel: string;
  dedicationNote: string;
  isUserInducted?: boolean;
}

export type CeremonyType = 'ring_night' | 'jersey_retirement' | 'hof_induction';

export type CeremonySpeechStyle = 'dynasty_vow' | 'fan_tribute' | 'legacy_torch';

export interface RingRecipientEntry {
  playerId: string;
  name: string;
  pos: string;
  ovr: number;
  roleTag: string;
}

export interface ChampionshipRingArtifact {
  id: string;
  season: string;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  teamPrimaryColor: string;
  teamSecondaryColor: string;
  ringNumber: number; // Franchise/dynasty ring index
  caratCount: number; // e.g., 16.4 ct
  diamondCount: number; // e.g., 98 custom diamonds
  engravedMotto: string;
  finalsMvpName: string;
  finalsMvpStats: string;
  runnerUpName: string;
  seriesScore: string;
  rosterRecipients: RingRecipientEntry[];
  bannerRaised: boolean;
  ceremonyDate?: string;
  speechStyle?: CeremonySpeechStyle;
  isCommemorativePreview?: boolean;
}

export interface CeremonyHistoryRecord {
  id: string;
  type: CeremonyType;
  season: string;
  date: string;
  teamId: string;
  teamAbbr: string;
  title: string;
  honoreeName: string;
  speechStyle: CeremonySpeechStyle;
  speechLabel: string;
  rewardSummary: string;
}

export type CareerRecordCategory =
  | 'pts'
  | 'reb'
  | 'ast'
  | 'stl'
  | 'blk'
  | 'tpm'
  | 'rings'
  | 'mvps'
  | 'fmvps';

export type PlayoffRecordCategory =
  | 'po_pts'
  | 'po_reb'
  | 'po_ast'
  | 'po_tpm'
  | 'finals_40pt'
  | 'po_40pt'
  | 'po_stl'
  | 'po_blk';

export type MilestoneOvertakeCategory = 'goat' | CareerRecordCategory | PlayoffRecordCategory;

export interface MilestoneOvertakeEvent {
  id: string;
  key: string;
  date: string;
  season: string;
  scope?: 'regular' | 'playoff';
  seriesLabel?: string;
  category: MilestoneOvertakeCategory;
  categoryLabel: string;
  overtakerId: string;
  overtakerName: string;
  overtakerTeamAbbr: string;
  overtakenName: string;
  newRank: number;
  previousRank: number | null;
  newValue: number;
  overtakenValue: number;
  unitLabel: string;
  articleId?: string;
  headline: string;
}

export interface LeagueRecordsState {
  records: LeagueRecordEntry[];
  retiredJerseys: RetiredJerseyEntry[];
  championshipRings?: ChampionshipRingArtifact[];
  ceremonyLog?: CeremonyHistoryRecord[];
  /** Phase 43: 가상시즌 누적 중 발생한 GOAT 순위 및 역대 통산기록 역전 마일스톤 연대기 */
  milestoneOvertakes?: MilestoneOvertakeEvent[];
  /** Phase 43: 중복 기사 방지용 역전 마일스톤 키 목록 */
  recordedOvertakeKeys?: string[];
}

// ---------------- PHASE 14: NBA NEWSROOM & MEDIA ECOSYSTEM ----------------

export type NewsCategory =
  | 'breaking'
  | 'game_recap'
  | 'trade_grade'
  | 'injury'
  | 'column'
  | 'team_beat';

export interface PanelComment {
  panelistName: string;
  showName: string;
  stance: 'praise' | 'critical' | 'hot_take' | 'analytical';
  quote: string;
}

export interface FanReactionComment {
  id: string;
  handle: string;
  teamAbbr?: string;
  sentiment: 'hype' | 'angry' | 'shocked' | 'meme';
  text: string;
  likes: number;
}

export interface TradeGradeEntry {
  teamId: string;
  teamAbbr: string;
  grade: 'A+' | 'A' | 'A-' | 'B+' | 'B' | 'B-' | 'C+' | 'C' | 'D' | 'F';
  summary: string;
}

export interface NewsArticle {
  id: string;
  date: string;
  season: string;
  category: NewsCategory;
  importance: 'headline' | 'major' | 'standard';
  outlet: string;
  author: string;
  headline: string;
  subheadline: string;
  body: string;
  teamIds: string[];
  playerIds: string[];
  tags: string[];
  tradeGrades?: TradeGradeEntry[];
  panelComments: PanelComment[];
  fanReactions: FanReactionComment[];
  relatedGameId?: string;
  bookmarked?: boolean;
  read?: boolean;
}

export interface InsiderSocialPost {
  id: string;
  date: string;
  authorName: string;
  handle: string;
  verified: boolean;
  tag: 'BREAKING' | 'INJURY' | 'TRADE' | 'STATS' | 'BUZZ';
  text: string;
  teamIds: string[];
  playerIds: string[];
  likes: number;
  reposts: number;
  replies: FanReactionComment[];
}

export interface PlayerOfWeekEntry {
  weekDate: string;
  conference: 'East' | 'West';
  playerId: string;
  name: string;
  teamId: string;
  ppg: number;
  rpg: number;
  apg: number;
}

export interface NewsFeedState {
  articles: NewsArticle[];
  socialPosts: InsiderSocialPost[];
  potwHistory: PlayerOfWeekEntry[];
  lastWeeklyColumnDate: string | null;
  lastReadNewsDate: string | null;
}

// ================= Phase 33~34: 공용 대화형 협상 · 면담 시스템 스키마 =================
export type DialogueDomain =
  | 'fa_negotiation'
  | 'contract_extension'
  | 'rookie_scale'
  | 'buyout'
  | 'trade_negotiation'
  | 'draft_trade'
  | 'sign_and_trade'
  // Phase 34 예약 (라커룸 · 프론트 · 소식함)
  | 'player_meeting'
  | 'role_promise_meeting'
  | 'press_conference'
  | 'owner_budget'
  | 'staff_interview'
  | 'inbox_event';

export type DialogueTone =
  | 'vision'
  | 'money'
  | 'role_trust'
  | 'apology'
  | 'firm'
  | 'ultimatum'
  | 'rude'
  | 'neutral';

export interface ParsedDialogueIntent {
  rawText: string;
  tones: DialogueTone[];
  primaryTone: DialogueTone;
  salaryUsd?: number;
  years?: number;
  option?: ContractOptionType;
  hasNtc?: boolean;
  rolePromise?: FaRolePromise;
  rookieScalePct?: number;
  buyoutGivebackPct?: number;
  pickProtection?: PickProtectionType;
  wantSwap?: boolean;
  cashUsd?: number;
  wantMax?: boolean;
  wantMin?: boolean;
  acceptCounter?: boolean;
  walkAway?: boolean;
  extractedTags: string[];
  isAmbiguous: boolean;
}

export interface DialogueImpactChip {
  label: string;
  positive: boolean;
}

export interface DialogueMessage {
  id: string;
  sender: 'counterparty' | 'gm' | 'system';
  senderName: string;
  text: string;
  turnNumber: number;
  extractedTags?: string[];
  impactChips?: DialogueImpactChip[];
  usedLlm?: boolean;
}

export interface DialogueCounterpartyProfile {
  name: string;
  title: string;
  subtitle: string;
  badgeLabel: string;
  accentColor: string;
  avatarAbbr: string;
  priorities: { label: string; weightPct: number; color: string }[];
  stanceNote: string;
}

export interface DialogueQuickPrompt {
  id: string;
  label: string;
  text: string;
  tone: DialogueTone;
}

export type RolePromiseResolutionAction = 'promote_starter' | 'renegotiate_role' | 'firm_stance';

export interface DialogueLiveTerms {
  // FA / Extension / S&T 공통
  years?: number;
  minYears?: number;
  maxYears?: number;
  firstYearSalary?: number;
  minSalary?: number;
  maxSalary?: number;
  askingSalary?: number;
  option?: ContractOptionType;
  hasNtc?: boolean;
  canOfferNtc?: boolean;
  rolePromise?: FaRolePromise;
  exceptionUsed?: FaExceptionType;
  raisePct?: number;
  // 1R 루키 스케일
  pickNumber?: number;
  draftYear?: number;
  rookieScalePct?: number;
  // 바이아웃 (자팀 베테랑 방출 또는 바이아웃 마켓 영입)
  buyoutMode?: 'own_waive' | 'market_sign';
  buyoutCandidateId?: string;
  buyoutGivebackPct?: number; // 12..30%
  // 정규 트레이드 / 드래프트 트레이드 / S&T
  tradeProposal?: MultiTeamTradeProposal;
  draftTradeProposal?: DraftNightTradeProposal;
  sntProposal?: SignAndTradeProposal;
  partnerTeamId?: string;
  // 상대 역제안 스냅샷 (클릭 한 번으로 좌측 조건에 반영)
  counterOfferNote?: string;
  counterOfferTerms?: {
    years?: number;
    firstYearSalary?: number;
    option?: ContractOptionType;
    rolePromise?: FaRolePromise;
    rookieScalePct?: number;
    buyoutGivebackPct?: number;
    tradeProposal?: MultiTeamTradeProposal;
    draftTradeProposal?: DraftNightTradeProposal;
  };
  // Phase 34: 라커룸 · 역할 약속 · 기자회견 · 구단주 예산 · 스태프 면접 · 소식함 이벤트
  meetingTopic?: PlayerMeetingTopic;
  rolePromiseResolution?: RolePromiseResolutionAction;
  pressQuestion?: PressConferenceTopic;
  ownerBudgetContext?: {
    projectedPayroll: number;
    context: 'fa' | 'trade' | 'snt';
    dealLabel?: string;
    approvalChancePct: number;
    estimatedTaxDelta: number;
  };
  staffCandidate?: StaffMember;
  /** Phase 35-D: 감독·코칭스태프 다년 계약 협상 조건 */
  staffAskingSalary?: number;
  staffMinSalary?: number;
  staffMaxSalary?: number;
  staffMinYears?: number;
  staffMaxYears?: number;
  staffBuyoutClause?: boolean;
  /** Phase 35-A: 연결된 에이전시 ID */
  agencyId?: AgencyId;
  /** Phase 35-B: 플레이오프 경기 전 전술 브리핑 연동 시리즈 ID */
  playoffSeriesId?: string;
  inboxEventRef?: {
    source: 'inbox' | 'modal';
    messageId?: string;
    event: NarrativeEvent;
  };
  selectedChoice?: NarrativeChoice;
  // 실시간 CBA / 구단주 경고
  cbaValid: boolean;
  cbaWarnings: string[];
  summaryHeadline: string;
}

export interface DialogueSession {
  id: string;
  domain: DialogueDomain;
  domainLabel: string;
  targetId: string;
  targetName: string;
  cooldownKey: string;
  cooldownDaysOnFail: number;
  openedDate: string;
  counterparty: DialogueCounterpartyProfile;
  patience: number; // 0..100
  trust: number; // 0..100
  agreementScore: number; // 0..100
  turn: number;
  maxTurns: number;
  status: 'active' | 'agreed' | 'walked_away' | 'closed';
  messages: DialogueMessage[];
  liveTerms: DialogueLiveTerms;
  quickPrompts: DialogueQuickPrompt[];
  persuasionBonus: number; // 대화 어조·설득으로 누적된 보정 (-18..+14)
  finalActionApplied?: boolean;
}

export interface DialogueCooldownEntry {
  key: string;
  domain: DialogueDomain;
  targetName: string;
  untilDate: string;
  reason: string;
}

export interface DialogueTranscriptEntry {
  id: string;
  date: string;
  domain: DialogueDomain;
  domainLabel: string;
  targetName: string;
  counterpartyName: string;
  outcome: 'agreed' | 'walked_away' | 'closed';
  summary: string;
  turnsCount: number;
  messages: DialogueMessage[];
}

// ================= Phase 35-A: 에이전트 관계도 · 구단 평판 네트워크 =================
export type AgencyId = 'klutch' | 'caa' | 'excel' | 'priority' | 'wme' | 'glushon';

export interface AgentRelationshipEvent {
  id: string;
  date: string;
  agencyId: AgencyId;
  delta: number;
  newScore: number;
  playerName: string;
  domain: DialogueDomain | 'system';
  reason: string;
}

export interface AgencyRelationshipState {
  agencyId: AgencyId;
  score: number; // 0..100
  dealsCompleted: number;
  dealsWalkedAway: number;
  lastContactDate: string | null;
  history: AgentRelationshipEvent[];
}

export interface AgentNetworkState {
  agencies: Record<AgencyId, AgencyRelationshipState>;
}

// ================= Phase 35-E: 5개년 캡 플래너 시나리오 북마크 =================
export interface SavedCapPlanBookmark {
  id: string;
  name: string;
  savedDate: string;
  capGrowthRatePct: number;
  optionOverrides: Record<string, 'default' | 'exercise' | 'decline'>;
  simulatedStretchPlayerIds: string[];
  simulatedSignings: {
    id: string;
    label: string;
    startSeasonYear: number;
    years: number;
    firstYearSalary: number;
    annualRaisePct: number;
  }[];
  includeIncompleteRosterCharge: boolean;
  tradeLabel?: string;
  tradeProposal?: MultiTeamTradeProposal | null;
  summaryTax5yr: number;
  repeaterYearsCount: number;
  secondApronYearsCount: number;
}

export interface PersistedGameSnapshot {
  meta: SaveSlotMeta;
  state: {
    season: string;
    currentDate: string;
    gamePhase: string;
    userTeamId: string;
    teams: Team[];
    freeAgents: FreeAgent[];
    logs: ActivityLog[];
    schedule?: ScheduledGame[];
    nbaCup?: NbaCupState | null;
    allStar?: AllStarWeekendState | null;
    showcaseResults?: Record<string, GameResult>;
    recentResults?: GameResult[];
    playerStats?: Record<string, PlayerSeasonStats>;
    playoffs?: PlayoffState | null;
    offseason?: OffseasonState | null;
    freeAgency?: FreeAgencyState | null;
    inbox?: InboxMessage[];
    prepReviewed?: boolean;
    leagueTrades?: LeagueTradeRecord[];
    userTradeBlockIds?: string[];
    scouting?: ScoutingState | null;
    currentAwards?: SeasonAwards | null;
    seasonHistory?: SeasonHistoryRecord[];
    careerStats?: Record<string, PlayerCareerStats>;
    hallOfFame?: HallOfFameInductee[];
    frontOffice?: FrontOfficeState | null;
    lockerRoom?: LockerRoomState | null;
    development?: DevelopmentState | null;
    deadlineMarket?: DeadlineMarketState | null;
    leagueSettings?: LeagueSettings;
    expansionDraft?: ExpansionDraftState | null;
    business?: TeamBusinessState | null;
    gmCareer?: GmCareerState | null;
    preseasonReport?: PreseasonProgressionReport | null;
    leagueRecords?: LeagueRecordsState | null;
    newsFeed?: NewsFeedState | null;
    preFaDecisions?: PreFaDecisionMap;
    dialogueCooldowns?: Record<string, DialogueCooldownEntry>;
    dialogueTranscripts?: DialogueTranscriptEntry[];
    agentNetwork?: AgentNetworkState | null;
    savedCapPlanScenarios?: SavedCapPlanBookmark[];
    /** Phase 37-C: D-Day 48시간 트레이드 데드라인 워룸 세이브 영속화 */
    deadlineCountdown?: import('../engine/ai/deadlineCountdownEngine').DeadlineCountdownState | null;
    /** Phase 38-A: 리그 루머 보드 · 에이전트 백채널 · 탬퍼링 리스크 세이브 영속화 */
    rumorBackchannel?: import('../engine/ai/rumorBackchannelEngine').RumorBackchannelState | null;
    /** Phase 38-B: 트레이닝 캠프 2K 스킬·뱃지 워크아웃 랩 & 멘토링 케미스트리 세이브 영속화 */
    trainingCampLab?: import('../engine/cba/trainingCampLabEngine').TrainingCampLabState | null;
    /** Phase 39-A: NBA 구단주 이사회(Board of Governors) 규정 개정 투표 & 리그 룰 진화 세이브 영속화 */
    boardOfGovernors?: import('../engine/ai/boardOfGovernorsEngine').BoardOfGovernorsState | null;
  };
}





