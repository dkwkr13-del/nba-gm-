import type {
  CBAConfig,
  FrontOfficeState,
  InboxMessage,
  LeagueSettings,
  OwnerArchetype,
  Team,
  TeamBusinessState,
} from '../../types/game';
import { formatMillions } from '../../utils/format';
import { getTeamMarketProfile } from '../cba/businessEngine';
import { getDaysUntilDate } from '../cba/cbaRulesEngine';
import { getOwnerArchetypeMeta, resolveOwnerArchetype } from '../cba/frontOfficeEngine';
import type { RumorBackchannelState } from './rumorBackchannelEngine';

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

export const DEFAULT_OFFICE_EVENT_SETTINGS: OfficeEventRandomSettings = {
  randomEventsEnabled: true,
  randomFrequency: 'normal',
  voteVolatilityEnabled: true,
};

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

export const DEFAULT_ACTIVE_LEAGUE_RULES: ActiveLeagueRules = {
  lotteryWeightsMode: 'standard_2026',
  secondApronAllowTwoPlayerAgg: false,
  awardMinGamesFullSeason: 65,
  tradeCashLimitBonus: 0,
  capGrowthOverridePct: null,
  playInEnabled: true,
  allStarFormat: 'east_vs_west',
  nbaCupBonusPoolEnabled: false,
  strictLoadManagementPolicy: false,
  expansionApproved: false,
};

export interface TeamOwnerVoteEntry {
  teamId: string;
  teamAbbr: string;
  teamName: string;
  teamColor: string;
  ownerArchetype: OwnerArchetype;
  ownerArchetypeLabel: string;
  stance: 'yes' | 'no' | 'undecided';
  conviction: number; // 0..100 (higher = harder to lobby)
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
  threshold: number; // NBA supermajority: 23 / 30 (75%+)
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
  // Phase 39-B: NBA League Office Random Event & Rule Add/Repeal Referendums
  officeEvents?: LeagueOfficeEventVote[];
  triggeredOfficeEventIds?: OfficeEventVoteId[];
  officeEventSettings?: OfficeEventRandomSettings;
  lastOfficeEventRollDate?: string;
}

interface ProposalTemplate {
  id: BogProposalId;
  category: BogProposalCategory;
  categoryLabel: string;
  title: string;
  summary: string;
  currentRuleText: string;
  proposedRuleText: string;
  proSummary: string;
  conSummary: string;
  effectSummary: string;
}

const PROPOSAL_CATALOG: ProposalTemplate[] = [
  {
    id: 'lottery_anti_tank',
    category: 'lottery',
    categoryLabel: '드래프트 로터리',
    title: '드래프트 로터리 탱킹 억제 개편안',
    summary: '최하위 3개 팀의 1순위 당첨 확률을 14% → 10%로 낮추고 4~10위 중하위권 구단의 로터리 비중을 균등 상향합니다.',
    currentRuleText: '하위 3팀 각 14.0% · #4(12.5%) · #5(10.5%)',
    proposedRuleText: '하위 3팀 각 10.0% · #4~#10 균등 상향(9.5%→6.5%)',
    proSummary: '고의 패배(탱킹) 유인을 축소하고 정규시즌 막판 경기 경쟁력을 높입니다.',
    conSummary: '스몰마켓 장기 리빌딩 구단의 프랜차이즈 슈퍼스타 수급이 어려워집니다.',
    effectSummary: '차기 드래프트 로터리 하위 3팀 1순위 확률 10.0% 균등화 적용',
  },
  {
    id: 'second_apron_relax_agg',
    category: 'cba',
    categoryLabel: 'CBA · 2nd Apron',
    title: '2nd Apron 트레이드 2인 연봉 합산 허용안',
    summary: '2nd Apron 초과 구단의 트레이드 유동성을 일부 회복해 최대 2명까지의 연봉 합산(Aggregation)을 허용합니다. (100% 매칭 엄수)',
    currentRuleText: '2nd Apron 초과 시 2인 이상 연봉 합산 전면 금지',
    proposedRuleText: '최대 2인 연봉 합산 허용 (3인 이상 금지 · 100% 매칭 유지)',
    proSummary: '우승권 구단의 데드라인 트레이드 경직성을 완화해 리그 거래량을 늘립니다.',
    conSummary: '고지출 빅마켓 구단의 로스터 재편이 쉬워져 스몰마켓 견제력이 약화됩니다.',
    effectSummary: '트레이드 엔진 2nd Apron 초과 구단 최대 2인 연봉 합산 합법화',
  },
  {
    id: 'award_min_games_58',
    category: 'awards',
    categoryLabel: '어워드 · CBA 규정',
    title: '어워드 최소 출전 경기 완화안 (65 → 58경기)',
    summary: '정규시즌 MVP·DPOY·All-NBA 수상 자격 최소 출전 기준을 65경기에서 58경기(20분+)로 하향 조정합니다.',
    currentRuleText: '정규시즌 65경기 × 20분 이상 출전 필수',
    proposedRuleText: '정규시즌 58경기 × 20분 이상 출전으로 완화',
    proSummary: '경미한 부상으로 15~20경기 결장한 슈퍼스타의 All-NBA·슈퍼맥스 자격 박탈을 방지합니다.',
    conSummary: '스타 선수의 로드 매니지먼트(휴식 결장) 증가 우려가 제기됩니다.',
    effectSummary: '어워드 엔진(MVP·DPOY·All-NBA) 최소 출전 기준 58경기로 완화',
  },
  {
    id: 'cap_growth_tv_surge',
    category: 'finance',
    categoryLabel: '샐러리캡 · 중계권',
    title: '신규 중계권 연동 연간 캡 상한 +10% 확대안',
    summary: '글로벌 스트리밍 중계권 수익 급증을 반영해 차기 시즌 샐러리캡·에이프런 연간 상승률을 최대치(+10%)로 즉시 상향합니다.',
    currentRuleText: '연간 샐러리캡 성장률 7% 스무딩 적용',
    proposedRuleText: '연간 샐러리캡·사치세·에이프런 성장률 +10% 상향',
    proSummary: '사치세·2nd Apron 압박이 크게 완화되고 대형 FA 시장이 활성화됩니다.',
    conSummary: '선수 연봉 인플레이션이 가속화되어 절세 구단의 운영 부담이 증가합니다.',
    effectSummary: '리그 샐러리캡 연간 성장률 10%로 영구 상향(차기 시즌 롤오버 적용)',
  },
  {
    id: 'trade_cash_boost',
    category: 'finance',
    categoryLabel: 'CBA · 트레이드 현금',
    title: '트레이드 현금 송출 한도 상향안 (+$2.5M)',
    summary: '시즌당 구단 트레이드 현금 송출·수령 한도를 +$2.5M 상향해 드래프트 나이트 2R 픽 거래 및 샐러리 덤프 유연성을 높입니다.',
    currentRuleText: '시즌당 트레이드 현금 한도 기본치 유지',
    proposedRuleText: '시즌당 트레이드 현금 한도 +$2.5M 영구 증액',
    proSummary: '2라운드 픽 매매와 소규모 계약 정리 트레이드가 훨씬 원활해집니다.',
    conSummary: '자금력이 풍부한 빅마켓 구단이 현금으로 유망주 픽을 매집할 수 있습니다.',
    effectSummary: 'CBA 트레이드 현금 송출/수령 한도 +$2.5M 영구 증액',
  },
  {
    id: 'lottery_playin_boost',
    category: 'lottery',
    categoryLabel: '드래프트 · 플레이인',
    title: '플레이인 탈락팀 로터리 역전 보너스안',
    summary: '플레이인 토너먼트까지 끝까지 경쟁한 #11~#14 시드 4개 구단의 로터리 1~4순위 당첨 가중치를 2배로 상향합니다.',
    currentRuleText: '플레이인 탈락 4팀(#11~#14) 합산 확률 5.0%',
    proposedRuleText: '플레이인 탈락 4팀(#11~#14) 합산 비중 2배 상향',
    proSummary: '시즌 막판 9~10위권 구단이 탱킹 대신 플레이인 경쟁을 끝까지 완주하게 합니다.',
    conSummary: '최하위 리빌딩 구단의 상위 픽 확보 안정성이 다소 낮아집니다.',
    effectSummary: '드래프트 로터리 플레이인 탈락 4팀 당첨 가중치 2배 상향 적용',
  },
];

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getBogApprovalThreshold(teamCount: number): number {
  return Math.ceil(Math.max(1, teamCount) * 0.75); // 30 teams -> 23, 32 teams -> 24
}

function recountVotes(votes: TeamOwnerVoteEntry[]): {
  yesCount: number;
  noCount: number;
  undecidedCount: number;
} {
  let yesCount = 0;
  let noCount = 0;
  let undecidedCount = 0;
  for (const v of votes) {
    if (v.stance === 'yes') yesCount += 1;
    else if (v.stance === 'no') noCount += 1;
    else undecidedCount += 1;
  }
  return { yesCount, noCount, undecidedCount };
}

/**
 * Evaluates a single AI owner's authentic vote stance based on real live franchise context
 * (owner archetype, standings win%, payroll vs luxury tax / 2nd Apron).
 */
function evaluateAiOwnerVote(params: {
  team: Team;
  proposalId: BogProposalId;
  cba: CBAConfig;
  seasonStartYear: number;
}): { stance: 'yes' | 'no' | 'undecided'; conviction: number; reason: string } {
  const { team, proposalId, cba, seasonStartYear } = params;
  const archetype = resolveOwnerArchetype(team);
  const gp = team.wins + team.losses;
  const winPct = gp > 0 ? team.wins / gp : Math.max(0.25, Math.min(0.75, 0.5 + (team.teamOvr - 78) * 0.032));
  const overSecondApron = team.payroll >= cba.secondApron;
  const overTax = team.payroll >= cba.luxuryTax;
  const jitter = (hashSeed(`${team.id}:${proposalId}:${seasonStartYear}`) % 19) - 9; // -9..+9

  let score = 56 + jitter; // Baseline slightly favorable so proposals hover near the 23/30 supermajority battleground
  let reason = '리그 장기 수익성 및 경쟁 균형 검토';

  switch (proposalId) {
    case 'lottery_anti_tank': {
      if (archetype === 'rebuilder' || winPct < 0.36) {
        score -= 28;
        reason = '리빌딩 핵심 자산인 최하위 1순위 로터리 확률 하락에 반대';
      } else if (winPct >= 0.44 && winPct <= 0.62) {
        score += 18;
        reason = '중위권·플레이인 경쟁 구단으로서 탱킹 억제 및 공정 보상 찬성';
      } else {
        score += 12;
        reason = '정규시즌 흥행·중계 가치 보호를 위해 고의 탱킹 억제 지지';
      }
      break;
    }
    case 'second_apron_relax_agg': {
      if (overSecondApron) {
        score += 28;
        reason = '2nd Apron 초과 구단으로서 트레이드 2인 합산 유동성 회복 강력 찬성';
      } else if (overTax || archetype === 'win_now') {
        score += 16;
        reason = '우승 도전 국면에서 샐러리 매칭 유연성 확보 찬성';
      } else if (archetype === 'tax_saver') {
        score -= 22;
        reason = '빅마켓 지출 구단 견제 및 CBA 형평성 유지를 위해 완화 반대';
      } else {
        score += 4;
        reason = '리그 트레이드 시장 활성화 측면에서 조건부 검토';
      }
      break;
    }
    case 'award_min_games_58': {
      const starCount = team.players.filter((p) => p.ovr >= 86).length;
      const vetStar = team.players.some((p) => p.ovr >= 85 && p.age >= 30);
      if (vetStar || starCount >= 2) {
        score += 20;
        reason = '핵심 베테랑 스타 보호 및 부상 결장 불이익 완화에 찬성';
      } else if (archetype === 'rebuilder') {
        score -= 12;
        reason = '젊은 로스터의 출전 내구성 강점을 유지하기 위해 현행 65경기 선호';
      } else {
        score += 8;
        reason = '선수노조(NBPA)와의 원만한 노사 협력을 고려해 58경기 완화 찬성';
      }
      break;
    }
    case 'cap_growth_tv_surge': {
      if (overTax || archetype === 'win_now' || archetype === 'sustainable_contender') {
        score += 22;
        reason = '캡 급등 시 사치세·에이프런 부담 경감 및 핵심 코어 유지 유리';
      } else if (archetype === 'tax_saver') {
        score -= 24;
        reason = '최소 페이롤(캡 플로어) 상승과 연봉 인플레이션 부담으로 반대';
      } else {
        score += 6;
        reason = '중계권 배당 확대와 FA 캡스페이스 확충 기대';
      }
      break;
    }
    case 'trade_cash_boost': {
      if (archetype === 'win_now' || overTax) {
        score += 18;
        reason = '드래프트 나이트 2R 픽 매입 및 로스터 미세 조정 유연성 확대 찬성';
      } else if (archetype === 'tax_saver') {
        score += 10;
        reason = '픽 매각을 통한 현금 수익 확보 기회 확대로 찬성';
      } else if (archetype === 'rebuilder') {
        score -= 14;
        reason = '자금력 우위 구단의 유망주 픽 매집 우려로 신중 반대';
      }
      break;
    }
    case 'lottery_playin_boost': {
      if (archetype === 'rebuilder' || winPct < 0.35) {
        score -= 24;
        reason = '최하위 리빌딩 팀의 로터리 지분 축소에 반대';
      } else if (winPct >= 0.42 && winPct <= 0.56) {
        score += 24;
        reason = '플레이인권 구단으로서 끝까지 경쟁한 보상 강화 적극 찬성';
      } else {
        score += 10;
        reason = '플레이인 토너먼트 긴장감과 막판 순위 경쟁 강화 지지';
      }
      break;
    }
  }

  // Classify cleanly into YES / UNDECIDED (swing owners user can lobby!) / NO
  if (score >= 60) {
    return { stance: 'yes', conviction: Math.min(95, score), reason };
  }
  if (score >= 47) {
    return { stance: 'undecided', conviction: 45 + (score - 47), reason: `부동층(경합) · ${reason}` };
  }
  return { stance: 'no', conviction: Math.min(94, 100 - score), reason };
}

function buildProposal(params: {
  template: ProposalTemplate;
  teams: Team[];
  userTeamId: string | null;
  season: string;
  seasonStartYear: number;
  cba: CBAConfig;
}): BogProposal {
  const { template, teams, userTeamId, season, seasonStartYear, cba } = params;
  const threshold = getBogApprovalThreshold(teams.length);

  const teamVotes: TeamOwnerVoteEntry[] = teams.map((t) => {
    const archetype = resolveOwnerArchetype(t);
    const meta = getOwnerArchetypeMeta(archetype);
    if (t.id === userTeamId) {
      return {
        teamId: t.id,
        teamAbbr: t.abbr,
        teamName: t.name,
        teamColor: t.colors.primary,
        ownerArchetype: archetype,
        ownerArchetypeLabel: meta.title,
        stance: 'undecided',
        conviction: 50,
        reason: '내 구단 투표 대기 중 (찬성/반대 직접 결정)',
        isUserTeam: true,
      };
    }
    const ai = evaluateAiOwnerVote({
      team: t,
      proposalId: template.id,
      cba,
      seasonStartYear,
    });
    return {
      teamId: t.id,
      teamAbbr: t.abbr,
      teamName: t.name,
      teamColor: t.colors.primary,
      ownerArchetype: archetype,
      ownerArchetypeLabel: meta.title,
      stance: ai.stance,
      conviction: ai.conviction,
      reason: ai.reason,
      isUserTeam: false,
    };
  });

  // Sort user team first, then alphabetically by abbr for clean grid scanning
  teamVotes.sort((a, b) => {
    if (a.isUserTeam !== b.isUserTeam) return a.isUserTeam ? -1 : 1;
    return a.teamAbbr.localeCompare(b.teamAbbr);
  });

  const counts = recountVotes(teamVotes);
  return {
    id: template.id,
    season,
    category: template.category,
    categoryLabel: template.categoryLabel,
    title: template.title,
    summary: template.summary,
    currentRuleText: template.currentRuleText,
    proposedRuleText: template.proposedRuleText,
    proSummary: template.proSummary,
    conSummary: template.conSummary,
    threshold,
    totalTeams: teams.length,
    userVote: null,
    status: 'open',
    teamVotes,
    ...counts,
  };
}

export function createInitialBogState(params: {
  teams: Team[];
  userTeamId: string | null;
  season: string;
  seasonStartYear: number;
  cba: CBAConfig;
  prev?: BoardOfGovernorsState | null;
  sessionTitle?: string;
  currentDate?: string;
}): BoardOfGovernorsState {
  const { teams, userTeamId, season, seasonStartYear, cba, prev } = params;
  const activeRules: ActiveLeagueRules = prev?.activeRules
    ? { ...DEFAULT_ACTIVE_LEAGUE_RULES, ...prev.activeRules }
    : { ...DEFAULT_ACTIVE_LEAGUE_RULES };

  // Filter out proposals already permanently enacted in activeRules
  const eligible = PROPOSAL_CATALOG.filter((tpl) => {
    if (tpl.id === 'lottery_anti_tank' && activeRules.lotteryWeightsMode === 'anti_tanking_flat') return false;
    if (tpl.id === 'lottery_playin_boost' && activeRules.lotteryWeightsMode === 'playin_boost') return false;
    if (tpl.id === 'second_apron_relax_agg' && activeRules.secondApronAllowTwoPlayerAgg) return false;
    if (tpl.id === 'award_min_games_58' && activeRules.awardMinGamesFullSeason === 58) return false;
    if (tpl.id === 'cap_growth_tv_surge' && activeRules.capGrowthOverridePct === 10) return false;
    if (tpl.id === 'trade_cash_boost' && activeRules.tradeCashLimitBonus > 0) return false;
    return true;
  });

  const pool = eligible.length >= 3 ? eligible : PROPOSAL_CATALOG;
  const offset = (seasonStartYear - 2026) % Math.max(1, pool.length);
  const chosen: ProposalTemplate[] = [];
  for (let i = 0; i < pool.length && chosen.length < 3; i += 1) {
    chosen.push(pool[(offset + i) % pool.length]);
  }

  const proposals = chosen.map((tpl) =>
    buildProposal({
      template: tpl,
      teams,
      userTeamId,
      season,
      seasonStartYear,
      cba,
    })
  );

  const officeEventSettings: OfficeEventRandomSettings = prev?.officeEventSettings
    ? { ...DEFAULT_OFFICE_EVENT_SETTINGS, ...prev.officeEventSettings }
    : { ...DEFAULT_OFFICE_EVENT_SETTINGS };

  const currentDate = params.currentDate ?? `${seasonStartYear}-10-20`;
  const existingOpenOfficeEvents = (prev?.officeEvents ?? []).filter((e) => e.status === 'open');
  const shouldSeedInitial = !prev && teams.length > 0;
  const initialOfficeEvents: LeagueOfficeEventVote[] = shouldSeedInitial
    ? [
        createOfficeEventVote({
          eventId: 'office_global_games_tour',
          teams,
          userTeamId,
          season,
          seasonStartYear,
          currentDate,
          cba,
          activeRules,
          voteVolatilityEnabled: officeEventSettings.voteVolatilityEnabled,
          isRandomTriggered: false,
        }),
      ]
    : existingOpenOfficeEvents;

  return {
    sessionSeason: season,
    sessionTitle:
      params.sessionTitle ??
      (prev ? `${season} 오프시즌 정기 구단주 이사회` : `${season} NBA 특별 구단주 이사회 총회`),
    proposals,
    lobbyCreditsRemaining: 3,
    maxLobbyCredits: 3,
    activeRules,
    enactedHistory: prev?.enactedHistory ?? [],
    lastSummitSeasonYear: seasonStartYear,
    officeEvents: initialOfficeEvents,
    triggeredOfficeEventIds: shouldSeedInitial
      ? ['office_global_games_tour']
      : prev?.sessionSeason === season
        ? (prev?.triggeredOfficeEventIds ?? [])
        : [],
    officeEventSettings,
    lastOfficeEventRollDate: prev?.sessionSeason === season ? prev?.lastOfficeEventRollDate : undefined,
  };
}

export function castUserBogVote(
  state: BoardOfGovernorsState,
  proposalId: BogProposalId,
  vote: 'yes' | 'no'
): BoardOfGovernorsState {
  const next = structuredClone(state);
  const prop = next.proposals.find((p) => p.id === proposalId);
  if (!prop || prop.status !== 'open') return next;

  prop.userVote = vote;
  prop.teamVotes = prop.teamVotes.map((tv) =>
    tv.isUserTeam
      ? {
          ...tv,
          stance: vote,
          conviction: 100,
          reason: vote === 'yes' ? '내 구단 찬성(YES) 표결 행사' : '내 구단 반대(NO) 표결 행사',
        }
      : tv
  );
  const counts = recountVotes(prop.teamVotes);
  prop.yesCount = counts.yesCount;
  prop.noCount = counts.noCount;
  prop.undecidedCount = counts.undecidedCount;
  return next;
}

export function lobbyTeamOwnerOnProposal(params: {
  state: BoardOfGovernorsState;
  proposalId: BogProposalId;
  targetTeamId: string;
  desiredVote: 'yes' | 'no';
  gmTrust: number;
  deterministicRoll?: number;
}): {
  state: BoardOfGovernorsState;
  flipped: boolean;
  message: string;
} {
  const { state, proposalId, targetTeamId, desiredVote, gmTrust, deterministicRoll } = params;
  const next = structuredClone(state);
  const prop = next.proposals.find((p) => p.id === proposalId);

  if (!prop || prop.status !== 'open') {
    return { state: next, flipped: false, message: '이미 표결이 마감된 안건입니다.' };
  }
  if (next.lobbyCreditsRemaining <= 0) {
    return { state: next, flipped: false, message: '이번 이사회 총회의 GM 로비 영향력을 모두 소진했습니다.' };
  }

  const target = prop.teamVotes.find((v) => v.teamId === targetTeamId && !v.isUserTeam);
  if (!target) {
    return { state: next, flipped: false, message: '로비 대상 구단주를 찾을 수 없습니다.' };
  }
  if (target.stance === desiredVote) {
    return {
      state: next,
      flipped: false,
      message: `${target.teamAbbr} 구단주는 이미 ${desiredVote === 'yes' ? '찬성' : '반대'} 입장입니다.`,
    };
  }

  next.lobbyCreditsRemaining -= 1;

  // Undecided owners flip very reliably (85~96%); opposing owners depend on gmTrust vs conviction
  const baseSuccessChance =
    target.stance === 'undecided'
      ? Math.min(96, 78 + Math.round(gmTrust * 0.2))
      : Math.max(25, Math.min(82, 58 + Math.round((gmTrust - target.conviction) * 0.6)));

  const roll =
    typeof deterministicRoll === 'number'
      ? deterministicRoll
      : hashSeed(`${proposalId}:${targetTeamId}:${desiredVote}:${next.lobbyCreditsRemaining}`) % 100;

  const flipped = roll < baseSuccessChance;
  if (flipped) {
    target.stance = desiredVote;
    target.lobbiedByUser = true;
    target.conviction = 78;
    target.reason =
      desiredVote === 'yes'
        ? 'GM 로비 설득 성공 — 찬성(YES)으로 입장 선회'
        : 'GM 로비 설득 성공 — 반대(NO)로 입장 선회';
  } else {
    target.lobbiedByUser = true;
    target.conviction = Math.max(40, target.conviction - 12);
    target.reason = `GM 로비 설득 거절 (기존 ${target.stance === 'no' ? '반대' : '보류'} 기조 유지)`;
  }

  const counts = recountVotes(prop.teamVotes);
  prop.yesCount = counts.yesCount;
  prop.noCount = counts.noCount;
  prop.undecidedCount = counts.undecidedCount;

  const label = desiredVote === 'yes' ? '찬성(YES)' : '반대(NO)';
  return {
    state: next,
    flipped,
    message: flipped
      ? `🤝 [로비 성공!] ${target.teamAbbr} 구단주를 설득해 ${label} 표로 전환했습니다! (찬성 ${prop.yesCount}/${prop.threshold})`
      : `⚠️ [로비 난항] ${target.teamAbbr} 구단주가 설득을 거절했습니다. (기존 입장 유지)`,
  };
}

export function finalizeBogProposalVote(params: {
  state: BoardOfGovernorsState;
  proposalId: BogProposalId;
  cba: CBAConfig;
  leagueSettings: LeagueSettings;
  currentDate: string;
}): {
  state: BoardOfGovernorsState;
  updatedCba: CBAConfig;
  updatedSettings: LeagueSettings;
  passed: boolean;
  inboxMessage: InboxMessage;
  logMessage: string;
} {
  const { state, proposalId, currentDate } = params;
  const next = structuredClone(state);
  const nextCba = structuredClone(params.cba);
  const nextSettings = structuredClone(params.leagueSettings);

  const prop = next.proposals.find((p) => p.id === proposalId);
  if (!prop) {
    throw new Error(`Proposal not found: ${proposalId}`);
  }

  // Resolve any remaining undecided owners deterministically (including user if skipped -> abstains as 'no')
  prop.teamVotes = prop.teamVotes.map((tv) => {
    if (tv.stance !== 'undecided') return tv;
    if (tv.isUserTeam) {
      return { ...tv, stance: 'no', reason: '기권 (가결 표 미산입)' };
    }
    const leansYes = tv.conviction >= 51;
    return {
      ...tv,
      stance: leansYes ? 'yes' : 'no',
      reason: leansYes
        ? '최종 표결 직전 찬성(YES) 선회'
        : '최종 표결 직전 신중 반대(NO) 선택',
    };
  });

  const counts = recountVotes(prop.teamVotes);
  prop.yesCount = counts.yesCount;
  prop.noCount = counts.noCount;
  prop.undecidedCount = 0;
  prop.finalizedDate = currentDate;

  const passed = prop.yesCount >= prop.threshold;
  prop.status = passed ? 'passed' : 'rejected';

  const tpl = PROPOSAL_CATALOG.find((t) => t.id === proposalId);
  let effectSummary = tpl?.effectSummary ?? prop.proposedRuleText;

  if (passed) {
    switch (proposalId) {
      case 'lottery_anti_tank':
        next.activeRules.lotteryWeightsMode = 'anti_tanking_flat';
        break;
      case 'lottery_playin_boost':
        next.activeRules.lotteryWeightsMode = 'playin_boost';
        break;
      case 'second_apron_relax_agg':
        next.activeRules.secondApronAllowTwoPlayerAgg = true;
        break;
      case 'award_min_games_58':
        next.activeRules.awardMinGamesFullSeason = 58;
        break;
      case 'cap_growth_tv_surge':
        next.activeRules.capGrowthOverridePct = 10;
        nextSettings.capGrowthRatePct = 10;
        break;
      case 'trade_cash_boost':
        next.activeRules.tradeCashLimitBonus += 2_500_000;
        nextCba.tradeCashLimit = (nextCba.tradeCashLimit ?? 8_495_000) + 2_500_000;
        effectSummary = `CBA 트레이드 현금 한도 ${formatMillions(nextCba.tradeCashLimit)}로 영구 상향`;
        break;
    }
  } else {
    effectSummary = `현행 규정 유지 (${prop.currentRuleText})`;
  }

  const record: EnactedRuleRecord = {
    id: `bog-hist-${proposalId}-${Date.now()}`,
    proposalId,
    season: prop.season,
    date: currentDate,
    title: prop.title,
    outcome: passed ? 'passed' : 'rejected',
    yesCount: prop.yesCount,
    noCount: prop.noCount,
    threshold: prop.threshold,
    effectSummary,
  };
  next.enactedHistory = [record, ...next.enactedHistory].slice(0, 24);

  const inboxMessage: InboxMessage = {
    id: `msg-bog-${proposalId}-${Date.now()}`,
    date: currentDate,
    category: 'media',
    senderName: 'NBA 커미셔너실 · 구단주 이사회',
    senderRole: 'Board of Governors Official Decree',
    subject: passed
      ? `🏛️ [규정 가결] 「${prop.title}」 ${prop.yesCount}-${prop.noCount} 최종 통과!`
      : `🏛️ [규정 부결] 「${prop.title}」 ${prop.yesCount}-${prop.noCount} (기준 ${prop.threshold}표 미달)`,
    body:
      `NBA 구단주 이사회(Board of Governors) 공식 표결 결과를 발표합니다.\n\n` +
      `• 상정 안건: ${prop.title}\n` +
      `• 최종 표결: 찬성 ${prop.yesCount}표 / 반대 ${prop.noCount}표 (가결 기준 ${prop.threshold}/${prop.totalTeams}표)\n` +
      `• 최종 판정: ${passed ? '✅ 가결 · 리그 공식 규정 즉시 발효' : '❌ 부결 · 현행 규정 유지'}\n` +
      `• 적용 효과: ${effectSummary}\n\n` +
      `[프런트 오피스 → 구단주 이사회]에서 역대 리그 룰 진화 연대기를 확인할 수 있습니다.`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'office',
    quickLinkLabel: '구단주 이사회 확인',
  };

  const logMessage = passed
    ? `🏛️ [구단주 이사회 가결] 「${prop.title}」 (${prop.yesCount}-${prop.noCount}) — ${effectSummary}`
    : `🏛️ [구단주 이사회 부결] 「${prop.title}」 (${prop.yesCount}-${prop.noCount}, 기준 ${prop.threshold}표 미달)`;

  return {
    state: next,
    updatedCba: nextCba,
    updatedSettings: nextSettings,
    passed,
    inboxMessage,
    logMessage,
  };
}

// ============================================================================
// Phase 39-B: NBA 사무국(League Office) 랜덤 이벤트 · 규정 추가/삭제 투표 엔진
// ============================================================================

export interface OfficeEventCatalogItem {
  id: OfficeEventVoteId;
  actionType: OfficeEventActionType;
  actionBadgeLabel: string;
  urgency: 'emergency' | 'seasonal' | 'commercial';
  majorityType: 'simple' | 'supermajority';
  title: string;
  summary: string;
  commissionerNote: string;
  passEffectText: string;
  rejectEffectText: string;
  targetToggleValue?: boolean | string | number;
}

export function getSimpleMajorityThreshold(teamCount: number): number {
  return Math.floor(Math.max(1, teamCount) / 2) + 1; // 30 -> 16, 32 -> 17
}

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  const yyyy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getOfficeEventSettings(
  state: BoardOfGovernorsState | null | undefined
): OfficeEventRandomSettings {
  return {
    ...DEFAULT_OFFICE_EVENT_SETTINGS,
    ...(state?.officeEventSettings ?? {}),
  };
}

export function getOfficeEventCatalog(
  activeRules: ActiveLeagueRules,
  teamCount = 30
): OfficeEventCatalogItem[] {
  const playInCurrentlyOn = activeRules.playInEnabled !== false;
  const award65CurrentlyOn = activeRules.awardMinGamesFullSeason > 0;
  const secondApronBanOn = !activeRules.secondApronAllowTwoPlayerAgg;
  const lotteryFlatOn = activeRules.lotteryWeightsMode === 'anti_tanking_flat';
  const allStarUsaWorldOn = activeRules.allStarFormat === 'usa_vs_world';
  const strictLoadMgmtOn = Boolean(activeRules.strictLoadManagementPolicy);

  const items: OfficeEventCatalogItem[] = [
    {
      id: 'office_global_games_tour',
      actionType: 'event',
      actionBadgeLabel: '🚨 사무국 이벤트',
      urgency: 'commercial',
      majorityType: 'simple',
      title: '🌍 글로벌 게임즈 해외 투어 특별 배당안',
      summary:
        '파리·도쿄·서울 글로벌 투어 정규시즌 특별 중계권 계약을 체결해 전 구단에 현금 배당금을 즉시 지급하는 상업 이벤트 안건입니다.',
      commissionerNote:
        '아담 실버 커미셔너: "글로벌 팬덤 확장은 리그 전체 수익의 핵심 동력입니다. 과반수 찬성 시 구단당 $6.0M 특별 배당을 즉시 집행합니다."',
      passEffectText: '구단 현금 +$6.0M 즉시 지급 · 팬 만족도 +6 · GM 신뢰 +3 (선수 피로 +3)',
      rejectEffectText: '해외 원정 일정 취소 · 전 선수 휴식 회복(피로 -4)',
    },
    {
      id: 'office_nba_cup_boost',
      actionType: 'event',
      actionBadgeLabel: '🚨 사무국 이벤트',
      urgency: 'seasonal',
      majorityType: 'simple',
      title: '🏆 에미레이츠 NBA 컵 상금 2배 & 사기 특전안',
      summary:
        '인시즌 토너먼트 흥행을 위해 라스베이거스 결선 상금 풀을 2배 증액하고 참가 구단에 운영 보너스 및 선수단 사기 버프를 지급합니다.',
      commissionerNote:
        '아담 실버 커미셔너: "11~12월 정규시즌의 긴장감을 끌어올릴 상금 증액안입니다. 과반수 동의로 즉시 상금 풀을 개방합니다."',
      passEffectText: 'NBA 컵 상금 풀 활성화 · 구단 현금 +$2.5M · 팀 케미스트리 +4',
      rejectEffectText: '현행 NBA 컵 상금 규모 유지',
    },
    {
      id: 'office_tampering_referendum',
      actionType: 'repeal',
      actionBadgeLabel: '🗑️ 경고 삭제·사면',
      urgency: 'emergency',
      majorityType: 'simple',
      title: '🚨 탬퍼링 특별 사면(경고 삭제) vs 감시 강화 표결',
      summary:
        '리그 전반의 비공식 에이전트 접촉 논란에 대해 기존 누적 탬퍼링 위험도·경고를 일괄 사면(삭제)할지, 오히려 감시를 강화할지 긴급 표결합니다.',
      commissionerNote:
        'NBA 법률위원회: "프런트오피스 간 과열된 물밑 접촉을 정리할 시점입니다. 사면 가결 시 누적 탬퍼링 위험도를 -20% 즉시 냉각합니다."',
      passEffectText: '탬퍼링 위험도 -20% 즉시 냉각(경고 삭제) · 에이전트 백채널 숨통 확보',
      rejectEffectText: '탬퍼링 감시 강화(위험도 +8%) · 준법 구단주 GM 신뢰 +4',
    },
    {
      id: 'office_allstar_usa_vs_world',
      actionType: allStarUsaWorldOn ? 'repeal' : 'add',
      actionBadgeLabel: allStarUsaWorldOn ? '🗑️ 포맷 삭제·원복' : '➕ 포맷 추가',
      urgency: 'seasonal',
      majorityType: 'simple',
      title: allStarUsaWorldOn
        ? '🗑️ 올스타 「USA vs WORLD」 폐지 · 동/서부 전통 복원안'
        : '⭐ 올스타전 「USA vs WORLD」 포맷 긴급 개편안',
      summary: allStarUsaWorldOn
        ? '현재 적용 중인 USA vs WORLD 올스타 포맷을 삭제하고 전통적인 동부 vs 서부 대결 구도로 원복하는 안건입니다.'
        : '올스타전 경쟁력 회복을 위해 미국 대표 vs 월드 올스타 국가대항전 포맷을 도입하고 글로벌 중계 보너스를 배당합니다.',
      commissionerNote: allStarUsaWorldOn
        ? '아담 실버 커미셔너: "전통적인 동부·서부 컨퍼런스 자존심 대결 복귀를 원하는 구단주들의 청원이 접수되어 표결에 부칩니다."'
        : '아담 실버 커미셔너: "요키치·돈치치·웸반야마 등 국제 스타들의 맞대결로 올스타 시청률을 끌어올릴 개편안입니다."',
      passEffectText: allStarUsaWorldOn
        ? '올스타전 전통 동부 vs 서부 복원 · 보수 팬층 만족도 +3'
        : '올스타 「USA vs WORLD」 발효 · 중계 보너스 +$3.5M · 팬 만족도 +5',
      rejectEffectText: allStarUsaWorldOn
        ? 'USA vs WORLD 포맷 유지'
        : '전통 동부 vs 서부 포맷 유지',
      targetToggleValue: allStarUsaWorldOn ? 'east_vs_west' : 'usa_vs_world',
    },
    {
      id: 'office_load_mgmt_crackdown',
      actionType: strictLoadMgmtOn ? 'repeal' : 'add',
      actionBadgeLabel: strictLoadMgmtOn ? '🗑️ 제재 삭제(폐지)' : '➕ 제재 추가',
      urgency: 'emergency',
      majorityType: 'supermajority',
      title: strictLoadMgmtOn
        ? '🗑️ 스타 로드 매니지먼트 강경 제재 폐지(삭제)안'
        : '🏥 스타 로드 매니지먼트 긴급 제재 도입안',
      summary: strictLoadMgmtOn
        ? '과도한 스타 출전 강제 제재를 삭제해 구단 메디컬 스태프의 자율적 로테이션 관리 권한을 회복합니다.'
        : '전국 중계 경기 스타 휴식 결장 시 구단 제재를 강화하는 긴급 정책을 도입해 관중·중계권 신뢰를 보호합니다.',
      commissionerNote: strictLoadMgmtOn
        ? 'NBPA·구단 공동 청원: "부상 예방과 선수 수명 보호를 위해 강경 로드 매니지먼트 제재를 폐지할 것을 요청합니다."'
        : '아담 실버 커미셔너: "티켓을 구매한 팬들이 건강한 슈퍼스타의 경기를 볼 권리를 지켜야 합니다. 3/4 동의로 제재를 발효합니다."',
      passEffectText: strictLoadMgmtOn
        ? '강경 제재 삭제 · 선수단 환영(팀 케미 +4, 피로 -3)'
        : '강경 제재 발효 · 팬 만족도 +6 · 구단주 GM 신뢰 +3',
      rejectEffectText: strictLoadMgmtOn
        ? '강경 로드 매니지먼트 제재 유지'
        : '현행 자율 관리 유지 · 선수노조 우호(팀 케미 +3)',
      targetToggleValue: !strictLoadMgmtOn,
    },
    {
      id: 'office_toggle_play_in',
      actionType: playInCurrentlyOn ? 'repeal' : 'add',
      actionBadgeLabel: playInCurrentlyOn ? '🗑️ 규정 삭제(폐지)' : '➕ 규정 추가(재도입)',
      urgency: 'emergency',
      majorityType: 'supermajority',
      title: playInCurrentlyOn
        ? '🗑️ 플레이-인 토너먼트 폐지(삭제) · 1~8위 직행 복원안'
        : '➕ 플레이-인 토너먼트 재도입(추가)안',
      summary: playInCurrentlyOn
        ? '7~10위 단판 플레이-인 토너먼트를 영구 삭제하고, 정규시즌 성적대로 동·서부 1~8위가 곧바로 1라운드(7전 4선승제)에 직행하도록 개편합니다.'
        : '삭제되었던 7~10위 플레이-인 토너먼트를 다시 추가해 시즌 막판 중위권 순위 경쟁과 중계 수익을 부활시킵니다.',
      commissionerNote: playInCurrentlyOn
        ? '구단주 위원회 긴급 발의: "82경기 성적의 가치를 지키기 위해 7·8위 시드가 단판 승부로 탈락하는 플레이-인 제도를 삭제하자는 안건입니다."'
        : '아담 실버 커미셔너: "시즌 막판 탱킹을 줄이고 포스트시즌 흥행을 극대화하는 플레이-인 토너먼트 재도입을 제안합니다."',
      passEffectText: playInCurrentlyOn
        ? '플레이-인 토너먼트 삭제 발효 → 플레이오프 1~8위 직행 (playoffs.ts 즉시 연동)'
        : '플레이-인 토너먼트 재도입 발효 → 7~10위 시드 결정전 부활 + 팬 만족도 +4',
      rejectEffectText: playInCurrentlyOn
        ? '현행 7~10위 플레이-인 토너먼트 유지'
        : '1~8위 직행 전통 플레이오프 포맷 유지',
      targetToggleValue: !playInCurrentlyOn,
    },
    {
      id: 'office_toggle_award_65g',
      actionType: award65CurrentlyOn ? 'repeal' : 'add',
      actionBadgeLabel: award65CurrentlyOn ? '🗑️ 규정 삭제(폐지)' : '➕ 규정 추가(재도입)',
      urgency: 'emergency',
      majorityType: 'supermajority',
      title: award65CurrentlyOn
        ? '🗑️ 수상 65경기 의무 출전 규정 폐지(삭제)안'
        : '➕ 수상 65경기 의무 출전 규정 재도입(추가)안',
      summary: award65CurrentlyOn
        ? 'MVP·DPOY·All-NBA 수상을 위한 65경기 최소 출전 컷라인을 전면 삭제해, 출전 경기 수와 무관하게 순수 시즌 퍼포먼스로 수상자를 선정합니다.'
        : '폐지되었던 정규시즌 65경기 최소 출전 규정을 다시 추가해 내구성과 꾸준한 출전을 수상 필수 조건으로 복원합니다.',
      commissionerNote: award65CurrentlyOn
        ? '구단주·선수노조 공동 발의: "부상 복귀를 무리하게 앞당기는 부작용을 막기 위해 65경기 의무 컷라인을 삭제하고자 합니다."'
        : '아담 실버 커미셔너: "정규시즌 MVP와 All-NBA는 시즌 대부분을 소화한 선수에게 돌아가야 합니다. 65경기 기준 재도입을 상정합니다."',
      passEffectText: award65CurrentlyOn
        ? '어워드 최소 출전 기준 0경기(폐지) · awardsEngine.ts 즉시 연동'
        : '어워드 최소 출전 기준 65경기 재도입 · awardsEngine.ts 즉시 연동',
      rejectEffectText: award65CurrentlyOn
        ? `현행 ${activeRules.awardMinGamesFullSeason}경기 출전 기준 유지`
        : '출전 경기 제한 없음(폐지 상태) 유지',
      targetToggleValue: award65CurrentlyOn ? 0 : 65,
    },
    {
      id: 'office_toggle_2nd_apron_agg',
      actionType: secondApronBanOn ? 'repeal' : 'add',
      actionBadgeLabel: secondApronBanOn ? '🗑️ 조항 삭제(폐지)' : '➕ 조항 추가(복원)',
      urgency: 'emergency',
      majorityType: 'supermajority',
      title: secondApronBanOn
        ? '🗑️ 2nd Apron 트레이드 합산 금지 조항 삭제안'
        : '➕ 2nd Apron 트레이드 합산 금지 조항 복원(추가)안',
      summary: secondApronBanOn
        ? '2nd Apron 초과 구단의 2인 연봉 합산 트레이드 금지 조항을 즉시 삭제해 트레이드 시장 유동성을 전면 개방합니다.'
        : '완화되었던 2nd Apron 초과 구단의 연봉 합산 금지 조항을 다시 추가해 빅마켓 지출 통제를 강화합니다.',
      commissionerNote: secondApronBanOn
        ? '컨텐더 구단 연합 발의: "과도한 2nd Apron 트레이드 동결이 리그 스타 이동을 막고 있습니다. 합산 금지 조항 삭제를 요청합니다."'
        : '스몰마켓 구단 연합 발의: "CBA 경쟁 균형 유지를 위해 2nd Apron 합산 금지 장치를 원상 복원해야 합니다."',
      passEffectText: secondApronBanOn
        ? '2nd Apron 합산 금지 삭제 → 최대 2인 합산 허용 (tradeEngine.ts 즉시 연동)'
        : '2nd Apron 합산 금지 복원 → 초과 구단 합산 전면 차단 (tradeEngine.ts 즉시 연동)',
      rejectEffectText: secondApronBanOn
        ? '2nd Apron 합산 전면 금지 유지'
        : '2nd Apron 최대 2인 합산 허용 유지',
      targetToggleValue: secondApronBanOn,
    },
    {
      id: 'office_toggle_lottery_flat',
      actionType: lotteryFlatOn ? 'repeal' : 'add',
      actionBadgeLabel: lotteryFlatOn ? '🗑️ 평탄화 삭제·원복' : '➕ 평탄화 추가',
      urgency: 'seasonal',
      majorityType: 'supermajority',
      title: lotteryFlatOn
        ? '🗑️ 로터리 평탄화 폐지(전통 최하위 우대 복원)안'
        : '➕ 드래프트 로터리 탱킹 억제 평탄화 추가안',
      summary: lotteryFlatOn
        ? '탱킹 억제용 평탄화 로터리(하위 3팀 10%)를 삭제하고, 전통적인 최하위 3팀 각 14.0% 우대 확률표로 원복합니다.'
        : '고의 패배를 막기 위해 최하위 3팀의 1순위 당첨 확률을 14%→10%로 낮추는 평탄화 로터리 규칙을 추가합니다.',
      commissionerNote: lotteryFlatOn
        ? '리빌딩 구단 연합 발의: "스몰마켓 구단의 유일한 반등 통로인 최하위 1순위 확률 14% 전통 규칙 복원을 요청합니다."'
        : '아담 실버 커미셔너: "정규시즌 후반 고의 패배 근절을 위해 로터리 확률 평탄화 추가안을 긴급 상정합니다."',
      passEffectText: lotteryFlatOn
        ? '로터리 표준 14% 확률표 복원 (offseasonEngine.ts 즉시 연동)'
        : '로터리 탱킹 억제 평탄화(10%) 발효 (offseasonEngine.ts 즉시 연동)',
      rejectEffectText: lotteryFlatOn
        ? '평탄화 로터리(10%) 유지'
        : '표준 로터리(14%) 유지',
      targetToggleValue: lotteryFlatOn ? 'standard_2026' : 'anti_tanking_flat',
    },
  ];

  // Include 32-Team Expansion Greenlight (especially meaningful when league is 30 teams)
  if (teamCount < 32 && !activeRules.expansionApproved) {
    items.push({
      id: 'office_expansion_greenlight',
      actionType: 'add',
      actionBadgeLabel: '➕ 리그 확장 승인',
      urgency: 'emergency',
      majorityType: 'supermajority',
      title: '🏙️ 시애틀·라스베이거스 32팀 리그 확장 & 가입 배당 승인안',
      summary:
        '시애틀 슈퍼소닉스 부활 및 라스베이거스 신생 구단 창단을 공식 승인하고, 기존 30개 구단에 신규 가입비 배당금을 즉시 분배합니다.',
      commissionerNote:
        '아담 실버 커미셔너: "역사적인 32팀 시대 개막 투표입니다. 3/4 찬성 시 각 구단에 $12.0M 확장 가입 배당금을 즉시 지급하고 익스팬션 센터를 개방합니다."',
      passEffectText: '구단 현금 +$12.0M 즉시 배당 · 32팀 익스팬션 공식 승인 · 익스팬션 센터 1클릭 개방',
      rejectEffectText: '30구단 현행 체제 유지 · 확장 논의 차기 시즌 연기',
      targetToggleValue: true,
    });
  }

  return items;
}

function evaluateAiOwnerOfficeEventVote(params: {
  team: Team;
  item: OfficeEventCatalogItem;
  cba: CBAConfig;
  seasonStartYear: number;
  voteVolatilityEnabled: boolean;
  randomFn?: () => number;
}): { stance: 'yes' | 'no' | 'undecided'; conviction: number; reason: string } {
  const { team, item, cba, seasonStartYear, voteVolatilityEnabled, randomFn } = params;
  const archetype = resolveOwnerArchetype(team);
  const market = getTeamMarketProfile(team);
  const gp = team.wins + team.losses;
  const winPct =
    gp > 0 ? team.wins / gp : Math.max(0.25, Math.min(0.75, 0.5 + (team.teamOvr - 78) * 0.032));
  const overSecondApron = team.payroll >= cba.secondApron;
  const overTax = team.payroll >= cba.luxuryTax;
  const baseDetJitter = (hashSeed(`${team.id}:${item.id}:${item.actionType}:${seasonStartYear}`) % 15) - 7;
  const randSwing = voteVolatilityEnabled
    ? Math.round(((randomFn ? randomFn() : Math.random()) - 0.5) * 24)
    : 0;

  let score = (item.majorityType === 'simple' ? 54 : 58) + baseDetJitter + randSwing;
  let reason = '리그 수익성 및 구단 이해관계 종합 검토';

  switch (item.id) {
    case 'office_global_games_tour': {
      if (market.tier === 'mega' || market.tier === 'large' || archetype === 'tax_saver') {
        score += 18;
        reason = '해외 중계·마케팅 배당금($6.0M) 및 글로벌 브랜드 확장 적극 찬성';
      } else if (archetype === 'win_now' && winPct >= 0.6) {
        score -= 14;
        reason = '우승 경쟁 중 장거리 해외 원정에 따른 주전 피로 누적 우려';
      } else {
        score += 6;
        reason = '구단 운영 현금 유입 및 팬덤 확대 효과 기대';
      }
      break;
    }
    case 'office_nba_cup_boost': {
      if (winPct >= 0.48 || archetype === 'win_now' || archetype === 'sustainable_contender') {
        score += 16;
        reason = 'NBA 컵 우승 상금 풀 확대 및 선수단 동기부여 강화 찬성';
      } else if (archetype === 'tax_saver') {
        score -= 10;
        reason = '리그 상금 풀 재원 분담 대비 수익성 신중 검토';
      } else {
        score += 5;
        reason = '인시즌 토너먼트 흥행 및 젊은 로스터 경험 축적 지지';
      }
      break;
    }
    case 'office_tampering_referendum': {
      if (archetype === 'win_now' || market.tier === 'mega' || market.tier === 'large') {
        score += 18;
        reason = 'FA·에이전트 협상 유연성 확보를 위해 탬퍼링 특별 사면(경고 삭제) 찬성';
      } else if (market.tier === 'small') {
        score -= 22;
        reason = '스몰마켓 스타 유출 방지를 위해 탬퍼링 사면 반대·엄격 감시 선호';
      } else {
        score += 2;
        reason = '리그 내 과열 경고 완화 필요성 검토';
      }
      break;
    }
    case 'office_allstar_usa_vs_world': {
      const wantsUsaWorld = item.targetToggleValue === 'usa_vs_world';
      const intlStarBoost = team.players.some((p) => p.ovr >= 85);
      if (wantsUsaWorld) {
        score += market.tier === 'mega' || intlStarBoost ? 16 : 6;
        reason = '글로벌 시청률 반등 및 중계 보너스($3.5M) 배당 기대';
      } else {
        score += market.tier === 'mid' || market.tier === 'small' ? 12 : -8;
        reason = '전통 동·서부 컨퍼런스 올스타 포맷 복원 검토';
      }
      break;
    }
    case 'office_load_mgmt_crackdown': {
      const wantsStrict = item.targetToggleValue === true;
      const vetStar = team.players.some((p) => p.ovr >= 86 && p.age >= 30);
      if (wantsStrict) {
        if (vetStar) {
          score -= 16;
          reason = '베테랑 핵심 스타 부상 관리를 위해 강경 제재 도입 신중 반대';
        } else {
          score += 18;
          reason = '홈 관중·중계 신뢰 보호를 위해 로드 매니지먼트 제재 도입 찬성';
        }
      } else {
        if (vetStar || archetype === 'win_now') {
          score += 20;
          reason = '플레이오프 대비 주전 로테이션 자율성 회복을 위해 제재 폐지 찬성';
        } else {
          score -= 14;
          reason = '팬 티켓 가치 보호를 위해 현행 로드 매니지먼트 제재 유지 선호';
        }
      }
      break;
    }
    case 'office_expansion_greenlight': {
      if (archetype === 'tax_saver' || market.tier === 'small' || market.tier === 'mid') {
        score += 20;
        reason = '신규 구단 가입비 배당금($12.0M) 즉시 유입에 강력 찬성';
      } else if (market.tier === 'mega') {
        score += 8;
        reason = '리그 전체 프랜차이즈 밸류 상승 기대 (중계 지분 희석은 검토)';
      } else {
        score += 14;
        reason = '시애틀·라스베이거스 시장 진출 및 장기 리그 성장 지지';
      }
      break;
    }
    case 'office_toggle_play_in': {
      const wantsRepeal = item.targetToggleValue === false;
      if (wantsRepeal) {
        if (winPct >= 0.54) {
          score += 20;
          reason = '상위 시드 보호 및 82경기 성적 공정성 강화를 위해 플레이-인 삭제 찬성';
        } else if (winPct >= 0.42 && winPct < 0.54) {
          score -= 22;
          reason = '9~10위 플레이-인 진출 기회와 홈 수익 보호를 위해 폐지 반대';
        } else {
          score += 8;
          reason = '전통 1~8위 직행 포맷 복원 검토';
        }
      } else {
        if (winPct >= 0.4 && winPct <= 0.55) {
          score += 22;
          reason = '중위권 포스트시즌 경쟁과 흥행 수익 확대를 위해 플레이-인 재도입 찬성';
        } else {
          score += 10;
          reason = '리그 막판 탱킹 방지 효과로 플레이-인 재도입 지지';
        }
      }
      break;
    }
    case 'office_toggle_award_65g': {
      const wantsRepeal = item.targetToggleValue === 0;
      const hasSuperstar = team.players.some((p) => p.ovr >= 88);
      if (wantsRepeal) {
        score += hasSuperstar ? 18 : 6;
        reason = hasSuperstar
          ? '부상 결장 스타의 수상·계약 불이익 해소를 위해 65경기 규정 삭제 찬성'
          : '출전 경기 컷라인 폐지 및 선수노조 화합 지지';
      } else {
        score += archetype === 'rebuilder' ? 16 : 10;
        reason = '정규시즌 출전 내구성 가치 회복을 위해 65경기 규정 재도입 찬성';
      }
      break;
    }
    case 'office_toggle_2nd_apron_agg': {
      const wantsRepealBan = item.targetToggleValue === true;
      if (wantsRepealBan) {
        if (overSecondApron || overTax || archetype === 'win_now') {
          score += 24;
          reason = '2nd Apron 트레이드 경직 해소를 위해 합산 금지 조항 삭제 찬성';
        } else if (archetype === 'tax_saver') {
          score -= 18;
          reason = '빅마켓 지출 통제 유지를 위해 합산 금지 삭제 반대';
        } else {
          score += 8;
          reason = '리그 트레이드 활성화 측면에서 조건부 찬성';
        }
      } else {
        if (archetype === 'tax_saver' || !overTax) {
          score += 20;
          reason = '샐러리 경쟁 균형 보호를 위해 2nd Apron 합산 금지 복원 찬성';
        } else {
          score -= 20;
          reason = '구단 트레이드 유연성 축소 우려로 합산 금지 복원 반대';
        }
      }
      break;
    }
    case 'office_toggle_lottery_flat': {
      const wantsFlat = item.targetToggleValue === 'anti_tanking_flat';
      if (wantsFlat) {
        if (archetype === 'rebuilder' || winPct < 0.36) {
          score -= 24;
          reason = '리빌딩 핵심 자산인 최하위 1순위 확률 축소 반대';
        } else {
          score += 16;
          reason = '정규시즌 막판 탱킹 억제를 위해 로터리 평탄화 추가 찬성';
        }
      } else {
        if (archetype === 'rebuilder' || winPct < 0.4) {
          score += 24;
          reason = '스몰마켓·리빌딩 반등 기회 회복을 위해 전통 14% 로터리 복원 찬성';
        } else {
          score += 4;
          reason = '리그 장기 세대교체 균형 측면에서 복원 검토';
        }
      }
      break;
    }
  }

  if (voteVolatilityEnabled && Math.abs(randSwing) >= 8) {
    reason = `${reason} (변심 스윙 ${randSwing > 0 ? `+${randSwing}` : randSwing})`;
  }

  if (score >= 60) {
    return { stance: 'yes', conviction: Math.min(95, score), reason };
  }
  if (score >= 47) {
    return {
      stance: 'undecided',
      conviction: 45 + (score - 47),
      reason: `부동층(경합) · ${reason}`,
    };
  }
  return { stance: 'no', conviction: Math.min(94, 100 - score), reason };
}

export function createOfficeEventVote(params: {
  eventId: OfficeEventVoteId;
  teams: Team[];
  userTeamId: string | null;
  season: string;
  seasonStartYear: number;
  currentDate: string;
  cba: CBAConfig;
  activeRules: ActiveLeagueRules;
  voteVolatilityEnabled?: boolean;
  isRandomTriggered?: boolean;
  randomFn?: () => number;
}): LeagueOfficeEventVote {
  const {
    eventId,
    teams,
    userTeamId,
    season,
    seasonStartYear,
    currentDate,
    cba,
    activeRules,
    voteVolatilityEnabled = true,
    isRandomTriggered = false,
    randomFn,
  } = params;

  const catalog = getOfficeEventCatalog(activeRules, teams.length);
  const item = catalog.find((c) => c.id === eventId) ?? catalog[0];
  const threshold =
    item.majorityType === 'simple'
      ? getSimpleMajorityThreshold(teams.length)
      : getBogApprovalThreshold(teams.length);

  const teamVotes: TeamOwnerVoteEntry[] = teams.map((t) => {
    const archetype = resolveOwnerArchetype(t);
    const meta = getOwnerArchetypeMeta(archetype);
    if (t.id === userTeamId) {
      return {
        teamId: t.id,
        teamAbbr: t.abbr,
        teamName: t.name,
        teamColor: t.colors.primary,
        ownerArchetype: archetype,
        ownerArchetypeLabel: meta.title,
        stance: 'undecided',
        conviction: 50,
        reason: '내 구단 투표 대기 중 (찬성/반대 직접 결정)',
        isUserTeam: true,
      };
    }
    const ai = evaluateAiOwnerOfficeEventVote({
      team: t,
      item,
      cba,
      seasonStartYear,
      voteVolatilityEnabled,
      randomFn,
    });
    return {
      teamId: t.id,
      teamAbbr: t.abbr,
      teamName: t.name,
      teamColor: t.colors.primary,
      ownerArchetype: archetype,
      ownerArchetypeLabel: meta.title,
      stance: ai.stance,
      conviction: ai.conviction,
      reason: ai.reason,
      isUserTeam: false,
    };
  });

  teamVotes.sort((a, b) => {
    if (a.isUserTeam !== b.isUserTeam) return a.isUserTeam ? -1 : 1;
    return a.teamAbbr.localeCompare(b.teamAbbr);
  });

  const counts = recountVotes(teamVotes);
  return {
    id: item.id,
    instanceId: `${item.id}-${currentDate}-${Math.floor((randomFn ? randomFn() : Math.random()) * 100000)}`,
    season,
    actionType: item.actionType,
    actionBadgeLabel: item.actionBadgeLabel,
    issuedDate: currentDate,
    deadlineDate: addDaysIso(currentDate, 7),
    urgency: item.urgency,
    isRandomTriggered,
    commissionerNote: item.commissionerNote,
    title: item.title,
    summary: item.summary,
    passEffectText: item.passEffectText,
    rejectEffectText: item.rejectEffectText,
    majorityType: item.majorityType,
    threshold,
    totalTeams: teams.length,
    userVote: null,
    status: 'open',
    teamVotes,
    ...counts,
    targetToggleValue: item.targetToggleValue,
  };
}

export function pickRandomOfficeEventId(params: {
  state: BoardOfGovernorsState;
  teamCount: number;
  tamperingRiskScore?: number;
  randomFn?: () => number;
}): OfficeEventVoteId | null {
  const { state, teamCount, tamperingRiskScore = 0, randomFn } = params;
  const catalog = getOfficeEventCatalog(state.activeRules, teamCount);
  const openIds = new Set((state.officeEvents ?? []).filter((e) => e.status === 'open').map((e) => e.id));
  const triggered = new Set(state.triggeredOfficeEventIds ?? []);

  // Prefer not-yet-triggered and not-currently-open events first; fallback to any not-currently-open event
  const freshPool = catalog.filter((c) => !openIds.has(c.id) && !triggered.has(c.id));
  const pool = freshPool.length > 0 ? freshPool : catalog.filter((c) => !openIds.has(c.id));
  if (pool.length === 0) return null;

  const weighted: { id: OfficeEventVoteId; weight: number }[] = pool.map((c) => {
    let weight = 10;
    if (c.id === 'office_tampering_referendum' && tamperingRiskScore >= 30) {
      weight = 34;
    } else if (c.actionType === 'repeal') {
      weight = 14; // Give repeal/add rule drama healthy visibility
    }
    return { id: c.id, weight };
  });

  const totalWeight = weighted.reduce((sum, w) => sum + w.weight, 0);
  let cursor = (randomFn ? randomFn() : Math.random()) * totalWeight;
  for (const entry of weighted) {
    cursor -= entry.weight;
    if (cursor <= 0) return entry.id;
  }
  return weighted[weighted.length - 1]?.id ?? null;
}

export function updateOfficeEventRandomSettings(
  state: BoardOfGovernorsState,
  patch: Partial<OfficeEventRandomSettings>
): BoardOfGovernorsState {
  const next = structuredClone(state);
  next.officeEventSettings = {
    ...DEFAULT_OFFICE_EVENT_SETTINGS,
    ...(next.officeEventSettings ?? {}),
    ...patch,
  };
  return next;
}

export function addOfficeEventToState(params: {
  state: BoardOfGovernorsState;
  eventId?: OfficeEventVoteId;
  teams: Team[];
  userTeamId: string | null;
  season: string;
  seasonStartYear: number;
  currentDate: string;
  cba: CBAConfig;
  tamperingRiskScore?: number;
  isRandomTriggered?: boolean;
  randomFn?: () => number;
}): {
  state: BoardOfGovernorsState;
  addedEvent: LeagueOfficeEventVote | null;
  message: string;
} {
  const {
    state,
    teams,
    userTeamId,
    season,
    seasonStartYear,
    currentDate,
    cba,
    tamperingRiskScore,
    isRandomTriggered = false,
    randomFn,
  } = params;
  const next = structuredClone(state);
  const existingEvents = next.officeEvents ?? [];
  const chosenId =
    params.eventId ??
    pickRandomOfficeEventId({
      state: next,
      teamCount: teams.length,
      tamperingRiskScore,
      randomFn,
    });

  if (!chosenId) {
    return {
      state: next,
      addedEvent: null,
      message: '현재 모든 사무국 이벤트·규정 안건이 이미 투표 테이블에 상정되어 있습니다.',
    };
  }

  const alreadyOpen = existingEvents.find((e) => e.id === chosenId && e.status === 'open');
  if (alreadyOpen) {
    return {
      state: next,
      addedEvent: null,
      message: `「${alreadyOpen.title}」 안건은 이미 진행 중입니다.`,
    };
  }

  const settings = getOfficeEventSettings(next);
  const created = createOfficeEventVote({
    eventId: chosenId,
    teams,
    userTeamId,
    season,
    seasonStartYear,
    currentDate,
    cba,
    activeRules: next.activeRules,
    voteVolatilityEnabled: settings.voteVolatilityEnabled,
    isRandomTriggered,
    randomFn,
  });

  next.officeEvents = [created, ...existingEvents].slice(0, 16);
  next.triggeredOfficeEventIds = Array.from(
    new Set([...(next.triggeredOfficeEventIds ?? []), chosenId])
  );

  return {
    state: next,
    addedEvent: created,
    message: isRandomTriggered
      ? `🎲 [사무국 랜덤 발의] 「${created.title}」 안건이 긴급 상정되었습니다! (마감 ${created.deadlineDate})`
      : `🏛️ [사무국 안건 추가] 「${created.title}」 안건을 투표 테이블에 상정했습니다.`,
  };
}

export function removeOfficeEventVote(
  state: BoardOfGovernorsState,
  eventId: OfficeEventVoteId
): { state: BoardOfGovernorsState; removedTitle: string | null; message: string } {
  const next = structuredClone(state);
  const events = next.officeEvents ?? [];
  const idx = events.findIndex((e) => e.id === eventId && e.status === 'open');
  if (idx === -1) {
    return {
      state: next,
      removedTitle: null,
      message: '삭제할 수 있는 미결 사무국 안건을 찾지 못했습니다.',
    };
  }
  const [removed] = events.splice(idx, 1);
  next.officeEvents = events;
  next.triggeredOfficeEventIds = (next.triggeredOfficeEventIds ?? []).filter((id) => id !== eventId);

  return {
    state: next,
    removedTitle: removed.title,
    message: `🗑️ [안건 삭제 완료] 「${removed.title}」 안건을 사무국 투표 목록에서 철회했습니다.`,
  };
}

export function castUserOfficeEventVote(
  state: BoardOfGovernorsState,
  eventId: OfficeEventVoteId,
  vote: 'yes' | 'no'
): BoardOfGovernorsState {
  const next = structuredClone(state);
  const ev = (next.officeEvents ?? []).find((e) => e.id === eventId && e.status === 'open');
  if (!ev) return next;

  ev.userVote = vote;
  ev.teamVotes = ev.teamVotes.map((tv) =>
    tv.isUserTeam
      ? {
          ...tv,
          stance: vote,
          conviction: 100,
          reason: vote === 'yes' ? '내 구단 찬성(YES) 표결 행사' : '내 구단 반대(NO) 표결 행사',
        }
      : tv
  );
  const counts = recountVotes(ev.teamVotes);
  ev.yesCount = counts.yesCount;
  ev.noCount = counts.noCount;
  ev.undecidedCount = counts.undecidedCount;
  return next;
}

export function lobbyTeamOwnerOnOfficeEvent(params: {
  state: BoardOfGovernorsState;
  eventId: OfficeEventVoteId;
  targetTeamId: string;
  desiredVote: 'yes' | 'no';
  gmTrust: number;
  deterministicRoll?: number;
}): {
  state: BoardOfGovernorsState;
  flipped: boolean;
  message: string;
} {
  const { state, eventId, targetTeamId, desiredVote, gmTrust, deterministicRoll } = params;
  const next = structuredClone(state);
  const ev = (next.officeEvents ?? []).find((e) => e.id === eventId && e.status === 'open');

  if (!ev) {
    return { state: next, flipped: false, message: '이미 표결이 마감된 사무국 안건입니다.' };
  }
  if (next.lobbyCreditsRemaining <= 0) {
    return {
      state: next,
      flipped: false,
      message: '이번 시즌 이사회 GM 로비 영향력을 모두 소진했습니다.',
    };
  }

  const target = ev.teamVotes.find((v) => v.teamId === targetTeamId && !v.isUserTeam);
  if (!target) {
    return { state: next, flipped: false, message: '로비 대상 구단주를 찾을 수 없습니다.' };
  }
  if (target.stance === desiredVote) {
    return {
      state: next,
      flipped: false,
      message: `${target.teamAbbr} 구단주는 이미 ${desiredVote === 'yes' ? '찬성' : '반대'} 입장입니다.`,
    };
  }

  next.lobbyCreditsRemaining -= 1;

  const baseSuccessChance =
    target.stance === 'undecided'
      ? Math.min(96, 80 + Math.round(gmTrust * 0.18))
      : Math.max(28, Math.min(84, 60 + Math.round((gmTrust - target.conviction) * 0.6)));

  const roll =
    typeof deterministicRoll === 'number'
      ? deterministicRoll
      : hashSeed(`${eventId}:${targetTeamId}:${desiredVote}:${next.lobbyCreditsRemaining}`) % 100;

  const flipped = roll < baseSuccessChance;
  if (flipped) {
    target.stance = desiredVote;
    target.lobbiedByUser = true;
    target.conviction = 78;
    target.reason =
      desiredVote === 'yes'
        ? 'GM 로비 설득 성공 — 찬성(YES)으로 입장 선회'
        : 'GM 로비 설득 성공 — 반대(NO)로 입장 선회';
  } else {
    target.lobbiedByUser = true;
    target.conviction = Math.max(40, target.conviction - 12);
    target.reason = `GM 로비 설득 거절 (기존 ${target.stance === 'no' ? '반대' : '보류'} 기조 유지)`;
  }

  const counts = recountVotes(ev.teamVotes);
  ev.yesCount = counts.yesCount;
  ev.noCount = counts.noCount;
  ev.undecidedCount = counts.undecidedCount;

  const label = desiredVote === 'yes' ? '찬성(YES)' : '반대(NO)';
  return {
    state: next,
    flipped,
    message: flipped
      ? `🤝 [로비 성공!] ${target.teamAbbr} 구단주를 ${label} 표로 설득했습니다! (찬성 ${ev.yesCount}/${ev.threshold})`
      : `⚠️ [로비 난항] ${target.teamAbbr} 구단주가 기존 입장을 고수했습니다.`,
  };
}

export function finalizeOfficeEventVote(params: {
  state: BoardOfGovernorsState;
  eventId: OfficeEventVoteId;
  teams: Team[];
  userTeamId: string | null;
  business: TeamBusinessState | null;
  frontOffice: FrontOfficeState | null;
  rumorBackchannel: RumorBackchannelState | null;
  currentDate: string;
  autoFinalized?: boolean;
}): {
  state: BoardOfGovernorsState;
  teams: Team[];
  business: TeamBusinessState | null;
  frontOffice: FrontOfficeState | null;
  rumorBackchannel: RumorBackchannelState | null;
  passed: boolean;
  inboxMessage: InboxMessage;
  logMessage: string;
} {
  const { state, eventId, userTeamId, currentDate, autoFinalized = false } = params;
  const next = structuredClone(state);
  const nextTeams = structuredClone(params.teams);
  const nextBusiness = params.business ? structuredClone(params.business) : null;
  const nextFo = params.frontOffice ? structuredClone(params.frontOffice) : null;
  const nextRumor = params.rumorBackchannel ? structuredClone(params.rumorBackchannel) : null;

  const ev = (next.officeEvents ?? []).find((e) => e.id === eventId && e.status === 'open');
  if (!ev) {
    throw new Error(`Open office event not found: ${eventId}`);
  }

  ev.teamVotes = ev.teamVotes.map((tv) => {
    if (tv.stance !== 'undecided') return tv;
    if (tv.isUserTeam) {
      return {
        ...tv,
        stance: 'no',
        reason: autoFinalized ? '기한 만료 자동 기권 (가결 표 미산입)' : '기권 (가결 표 미산입)',
      };
    }
    const leansYes = tv.conviction >= 51;
    return {
      ...tv,
      stance: leansYes ? 'yes' : 'no',
      reason: leansYes ? '최종 표결 직전 찬성(YES) 선회' : '최종 표결 직전 신중 반대(NO)',
    };
  });

  const counts = recountVotes(ev.teamVotes);
  ev.yesCount = counts.yesCount;
  ev.noCount = counts.noCount;
  ev.undecidedCount = 0;
  ev.finalizedDate = currentDate;

  const passed = ev.yesCount >= ev.threshold;
  ev.status = passed ? 'passed' : 'rejected';

  const userTeam = nextTeams.find((t) => t.id === userTeamId);
  let effectSummary = passed ? ev.passEffectText : ev.rejectEffectText;

  const adjustUserFatigue = (delta: number) => {
    if (!userTeam) return;
    for (const p of userTeam.players) {
      p.fatigue = Math.max(0, Math.min(100, (p.fatigue ?? 0) + delta));
    }
  };
  const adjustUserChem = (delta: number) => {
    if (!userTeam) return;
    userTeam.chemistry = Math.max(0, Math.min(100, (userTeam.chemistry ?? 75) + delta));
  };

  switch (ev.id) {
    case 'office_global_games_tour': {
      if (passed) {
        if (nextBusiness) {
          nextBusiness.cashReserve += 6_000_000;
          nextBusiness.fanSatisfaction = Math.min(100, nextBusiness.fanSatisfaction + 6);
        }
        if (nextFo) nextFo.gmTrust = Math.min(100, nextFo.gmTrust + 3);
        adjustUserFatigue(3);
      } else {
        adjustUserFatigue(-4);
      }
      break;
    }
    case 'office_nba_cup_boost': {
      if (passed) {
        next.activeRules.nbaCupBonusPoolEnabled = true;
        if (nextBusiness) nextBusiness.cashReserve += 2_500_000;
        adjustUserChem(4);
      }
      break;
    }
    case 'office_tampering_referendum': {
      if (passed) {
        if (nextRumor) {
          nextRumor.tamperingRiskScore = Math.max(0, nextRumor.tamperingRiskScore - 20);
        }
      } else {
        if (nextRumor) {
          nextRumor.tamperingRiskScore = Math.min(100, nextRumor.tamperingRiskScore + 8);
        }
        if (nextFo) nextFo.gmTrust = Math.min(100, nextFo.gmTrust + 4);
      }
      break;
    }
    case 'office_allstar_usa_vs_world': {
      if (passed) {
        const nextFormat =
          ev.targetToggleValue === 'east_vs_west' ? 'east_vs_west' : 'usa_vs_world';
        next.activeRules.allStarFormat = nextFormat;
        if (nextFormat === 'usa_vs_world') {
          if (nextBusiness) {
            nextBusiness.cashReserve += 3_500_000;
            nextBusiness.fanSatisfaction = Math.min(100, nextBusiness.fanSatisfaction + 5);
          }
        } else if (nextBusiness) {
          nextBusiness.fanSatisfaction = Math.min(100, nextBusiness.fanSatisfaction + 3);
        }
      }
      break;
    }
    case 'office_load_mgmt_crackdown': {
      if (passed) {
        const nextStrict = ev.targetToggleValue === true;
        next.activeRules.strictLoadManagementPolicy = nextStrict;
        if (nextStrict) {
          if (nextBusiness) {
            nextBusiness.fanSatisfaction = Math.min(100, nextBusiness.fanSatisfaction + 6);
          }
          if (nextFo) nextFo.gmTrust = Math.min(100, nextFo.gmTrust + 3);
        } else {
          adjustUserChem(4);
          adjustUserFatigue(-3);
        }
      } else if (ev.targetToggleValue === true) {
        adjustUserChem(3);
      }
      break;
    }
    case 'office_expansion_greenlight': {
      if (passed) {
        next.activeRules.expansionApproved = true;
        if (nextBusiness) {
          nextBusiness.cashReserve += 12_000_000;
          nextBusiness.fanSatisfaction = Math.min(100, nextBusiness.fanSatisfaction + 5);
        }
      }
      break;
    }
    case 'office_toggle_play_in': {
      if (passed) {
        const nextPlayIn = ev.targetToggleValue === true;
        next.activeRules.playInEnabled = nextPlayIn;
        if (nextPlayIn && nextBusiness) {
          nextBusiness.fanSatisfaction = Math.min(100, nextBusiness.fanSatisfaction + 4);
        }
      }
      break;
    }
    case 'office_toggle_award_65g': {
      if (passed) {
        next.activeRules.awardMinGamesFullSeason = ev.targetToggleValue === 0 ? 0 : 65;
      }
      break;
    }
    case 'office_toggle_2nd_apron_agg': {
      if (passed) {
        next.activeRules.secondApronAllowTwoPlayerAgg = ev.targetToggleValue === true;
      }
      break;
    }
    case 'office_toggle_lottery_flat': {
      if (passed) {
        next.activeRules.lotteryWeightsMode =
          ev.targetToggleValue === 'anti_tanking_flat' ? 'anti_tanking_flat' : 'standard_2026';
      }
      break;
    }
  }

  // Allow future opposite-direction re-proposals after a bidirectional rule passes
  if (
    passed &&
    (ev.id === 'office_toggle_play_in' ||
      ev.id === 'office_toggle_award_65g' ||
      ev.id === 'office_toggle_2nd_apron_agg' ||
      ev.id === 'office_toggle_lottery_flat' ||
      ev.id === 'office_allstar_usa_vs_world' ||
      ev.id === 'office_load_mgmt_crackdown')
  ) {
    next.triggeredOfficeEventIds = (next.triggeredOfficeEventIds ?? []).filter((id) => id !== ev.id);
  }

  if (autoFinalized) {
    effectSummary = `[기한 만료 자동 표결] ${effectSummary}`;
  }

  const record: EnactedRuleRecord = {
    id: `office-hist-${ev.id}-${Date.now()}`,
    proposalId: ev.id,
    season: ev.season,
    date: currentDate,
    title: ev.title,
    outcome: passed ? 'passed' : 'rejected',
    yesCount: ev.yesCount,
    noCount: ev.noCount,
    threshold: ev.threshold,
    effectSummary,
    source: 'office_event',
    actionType: ev.actionType,
  };
  next.enactedHistory = [record, ...next.enactedHistory].slice(0, 30);

  const inboxMessage: InboxMessage = {
    id: `msg-office-ev-${ev.id}-${Date.now()}`,
    date: currentDate,
    category: 'media',
    senderName: 'NBA 사무국 · 커미셔너실',
    senderRole: 'League Office Referendum Decree',
    subject: passed
      ? `🚨 [사무국 투표 가결] 「${ev.title}」 (${ev.yesCount}-${ev.noCount})`
      : `🚨 [사무국 투표 부결] 「${ev.title}」 (${ev.yesCount}-${ev.noCount}, 기준 ${ev.threshold}표)`,
    body:
      `NBA 사무국 긴급·시즌 이벤트 표결 최종 결과를 공식 발표합니다.\n\n` +
      `• 안건 구분: ${ev.actionBadgeLabel}${ev.isRandomTriggered ? ' (랜덤 돌발 발의)' : ''}\n` +
      `• 상정 안건: ${ev.title}\n` +
      `• 최종 표결: 찬성 ${ev.yesCount}표 / 반대 ${ev.noCount}표 (기준 ${ev.threshold}/${ev.totalTeams}표 · ${ev.majorityType === 'simple' ? '과반수' : '3/4 슈퍼메조리티'})\n` +
      `• 최종 판정: ${passed ? '✅ 가결 · 즉시 집행 완료' : '❌ 부결'}\n` +
      `• 적용 효과: ${effectSummary}`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'office',
    quickLinkLabel: '사무국 투표 기록 확인',
  };

  const logMessage = passed
    ? `🚨 [사무국 투표 가결] 「${ev.title}」 (${ev.yesCount}-${ev.noCount}) — ${effectSummary}`
    : `🚨 [사무국 투표 부결] 「${ev.title}」 (${ev.yesCount}-${ev.noCount}) — ${effectSummary}`;

  return {
    state: next,
    teams: nextTeams,
    business: nextBusiness,
    frontOffice: nextFo,
    rumorBackchannel: nextRumor,
    passed,
    inboxMessage,
    logMessage,
  };
}

export function evaluateOfficeEventOnSim(params: {
  bog: BoardOfGovernorsState | null;
  teams: Team[];
  userTeamId: string | null;
  season: string;
  seasonStartYear: number;
  currentDate: string;
  cba: CBAConfig;
  business: TeamBusinessState | null;
  frontOffice: FrontOfficeState | null;
  rumorBackchannel: RumorBackchannelState | null;
  randomFn?: () => number;
}): {
  bog: BoardOfGovernorsState;
  teams: Team[];
  business: TeamBusinessState | null;
  frontOffice: FrontOfficeState | null;
  rumorBackchannel: RumorBackchannelState | null;
  inboxMessages: InboxMessage[];
  logMessages: string[];
  justTriggeredEvent: LeagueOfficeEventVote | null;
} {
  let nextBog =
    params.bog
      ? structuredClone(params.bog)
      : createInitialBogState({
          teams: params.teams,
          userTeamId: params.userTeamId,
          season: params.season,
          seasonStartYear: params.seasonStartYear,
          cba: params.cba,
          currentDate: params.currentDate,
        });

  let nextTeams = params.teams;
  let nextBusiness = params.business;
  let nextFo = params.frontOffice;
  let nextRumor = params.rumorBackchannel;
  const inboxMessages: InboxMessage[] = [];
  const logMessages: string[] = [];

  // 1. Auto-finalize any open office event whose deadline has passed
  const expiredIds = (nextBog.officeEvents ?? [])
    .filter((ev) => ev.status === 'open' && params.currentDate > ev.deadlineDate)
    .map((ev) => ev.id);

  for (const expId of expiredIds) {
    const fin = finalizeOfficeEventVote({
      state: nextBog,
      eventId: expId,
      teams: nextTeams,
      userTeamId: params.userTeamId,
      business: nextBusiness,
      frontOffice: nextFo,
      rumorBackchannel: nextRumor,
      currentDate: params.currentDate,
      autoFinalized: true,
    });
    nextBog = fin.state;
    nextTeams = fin.teams;
    nextBusiness = fin.business;
    nextFo = fin.frontOffice;
    nextRumor = fin.rumorBackchannel;
    inboxMessages.push(fin.inboxMessage);
    logMessages.push(fin.logMessage);
  }

  // 2. Random in-season League Office event trigger (respects randomEventsEnabled ON/OFF + frequency!)
  let justTriggeredEvent: LeagueOfficeEventVote | null = null;
  const settings = getOfficeEventSettings(nextBog);
  const openCount = (nextBog.officeEvents ?? []).filter((e) => e.status === 'open').length;
  const seasonTriggeredCount = (nextBog.officeEvents ?? []).filter(
    (e) => e.season === params.season && e.isRandomTriggered
  ).length;

  const maxPerSeason =
    settings.randomFrequency === 'chaos' ? 6 : settings.randomFrequency === 'low' ? 2 : 4;
  const baseWeeklyChance =
    settings.randomFrequency === 'chaos' ? 0.52 : settings.randomFrequency === 'low' ? 0.14 : 0.28;

  const daysSinceLastRoll = nextBog.lastOfficeEventRollDate
    ? getDaysUntilDate(nextBog.lastOfficeEventRollDate, params.currentDate)
    : 999;

  if (
    settings.randomEventsEnabled &&
    openCount < 2 &&
    seasonTriggeredCount < maxPerSeason &&
    daysSinceLastRoll >= 7
  ) {
    nextBog.lastOfficeEventRollDate = params.currentDate;
    const tamperingRisk = nextRumor?.tamperingRiskScore ?? 0;
    const effectiveChance = tamperingRisk >= 30 ? Math.max(baseWeeklyChance, 0.72) : baseWeeklyChance;
    const roll = params.randomFn ? params.randomFn() : Math.random();

    if (roll < effectiveChance) {
      const addRes = addOfficeEventToState({
        state: nextBog,
        teams: nextTeams,
        userTeamId: params.userTeamId,
        season: params.season,
        seasonStartYear: params.seasonStartYear,
        currentDate: params.currentDate,
        cba: params.cba,
        tamperingRiskScore: tamperingRisk,
        isRandomTriggered: true,
        randomFn: params.randomFn,
      });
      nextBog = addRes.state;
      if (addRes.addedEvent) {
        justTriggeredEvent = addRes.addedEvent;
        logMessages.push(addRes.message);
        inboxMessages.push({
          id: `msg-office-call-${addRes.addedEvent.instanceId}`,
          date: params.currentDate,
          category: 'media',
          senderName: 'NBA 사무국 · 아담 실버 커미셔너',
          senderRole: 'Urgent League Office Ballot',
          subject: `🚨 [긴급 투표 소집] 「${addRes.addedEvent.title}」 (마감 ${addRes.addedEvent.deadlineDate})`,
          body:
            `${addRes.addedEvent.commissionerNote}\n\n` +
            `• 안건 구분: ${addRes.addedEvent.actionBadgeLabel}\n` +
            `• 가결 기준: ${addRes.addedEvent.threshold}/${addRes.addedEvent.totalTeams}구단 (${addRes.addedEvent.majorityType === 'simple' ? '과반수' : '3/4 슈퍼메조리티'})\n` +
            `• 투표 마감일: ${addRes.addedEvent.deadlineDate} (미투표 시 자동 마감)\n` +
            `• 가결 시 효과: ${addRes.addedEvent.passEffectText}`,
          read: false,
          requiresAction: true,
          quickLinkTab: 'office',
          quickLinkLabel: '사무국 긴급 투표장 입장',
        });
      }
    }
  }

  return {
    bog: nextBog,
    teams: nextTeams,
    business: nextBusiness,
    frontOffice: nextFo,
    rumorBackchannel: nextRumor,
    inboxMessages,
    logMessages,
    justTriggeredEvent,
  };
}

