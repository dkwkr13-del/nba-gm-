import type {
  CBAConfig,
  InboxMessage,
  LeagueSettings,
  OwnerArchetype,
  Team,
} from '../types/game';
import { formatMillions } from '../utils/format';
import { getOwnerArchetypeMeta, resolveOwnerArchetype } from './frontOfficeEngine';

export type BogProposalId =
  | 'lottery_anti_tank'
  | 'second_apron_relax_agg'
  | 'award_min_games_58'
  | 'cap_growth_tv_surge'
  | 'trade_cash_boost'
  | 'lottery_playin_boost';

export type BogProposalCategory = 'lottery' | 'cba' | 'awards' | 'finance';

export interface ActiveLeagueRules {
  lotteryWeightsMode: 'standard_2026' | 'anti_tanking_flat' | 'playin_boost';
  secondApronAllowTwoPlayerAgg: boolean;
  awardMinGamesFullSeason: 65 | 58 | 70;
  tradeCashLimitBonus: number;
  capGrowthOverridePct: number | null;
}

export const DEFAULT_ACTIVE_LEAGUE_RULES: ActiveLeagueRules = {
  lotteryWeightsMode: 'standard_2026',
  secondApronAllowTwoPlayerAgg: false,
  awardMinGamesFullSeason: 65,
  tradeCashLimitBonus: 0,
  capGrowthOverridePct: null,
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

export interface EnactedRuleRecord {
  id: string;
  proposalId: BogProposalId;
  season: string;
  date: string;
  title: string;
  outcome: 'passed' | 'rejected';
  yesCount: number;
  noCount: number;
  threshold: number;
  effectSummary: string;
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
}): BoardOfGovernorsState {
  const { teams, userTeamId, season, seasonStartYear, cba, prev } = params;
  const activeRules: ActiveLeagueRules = prev?.activeRules
    ? { ...prev.activeRules }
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
