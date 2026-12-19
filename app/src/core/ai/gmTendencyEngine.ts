import type {
  ActivityLog,
  CBAConfig,
  DeadlineRumorItem,
  InboxMessage,
  MarketShiftEvent,
  MarketShiftType,
  Player,
  Team,
} from '../../types/game';
import { formatMillions, formatMillionsShort } from '../../utils/format';

export type GmLiveTradeStance = 'Buyer' | 'Seller' | 'Watcher';
export type TeamMarketTier = 'contender' | 'buyer' | 'seller' | 'tanking';

export type AiGmArchetype =
  | 'all_in_aggressor'
  | 'asset_hoarder'
  | 'cap_surgeon'
  | 'star_hunter'
  | 'balanced_architect';

export interface GmTradeBlockTarget {
  player: Player;
  reason: string;
}

export interface TeamCapFlexibilitySummary {
  label: '매우 여유' | '여유' | '보통' | '타이트' | '2nd Apron 압박';
  badgeClass: 'badge-green' | 'badge-sky' | 'badge-amber' | 'badge-red';
  detailText: string;
  gaugePct: number; // 0..100 (higher = more flexibility)
  firstRoundPickCount: number;
}

export interface TeamGmIntelligenceProfile {
  teamId: string;
  teamAbbr: string;
  teamName: string;
  conference: 'East' | 'West';
  confRank: number;
  wins: number;
  losses: number;
  teamOvr: number;
  primaryColor: string;
  gmName: string;
  gmDirection: string;
  financeStyle: string;
  gmArchetype: AiGmArchetype;
  gmArchetypeLabel: string;
  gmSummaryNote: string;
  marketTier: TeamMarketTier;
  marketTierLabel: string;
  liveStance: GmLiveTradeStance;
  isFireSale: boolean;
  winNowScore: number; // 5..98
  futurePicksScore: number; // 5..98
  aggressiveness: number; // 20..95
  pickValuationMult: number; // 0.80..1.35
  starValuationMult: number; // 0.88..1.22
  youthValuationMult: number; // 0.85..1.32
  capReliefPriority: number; // 0..100
  untouchables: Player[];
  tradeBlockTargets: GmTradeBlockTarget[];
  teamNeeds: string[];
  capFlexibility: TeamCapFlexibilitySummary;
}

export interface LeagueMarketOverview {
  totalTeams: number;
  contenderCount: number;
  buyerCount: number;
  sellerCount: number;
  tankingCount: number;
  activeMarketTeams: number;
  tradeBlockTotal: number;
  activityLevelLabel: '매우 활발' | '활발' | '보통';
}

export interface GmTradeNegotiationModifiers {
  pickMult: number;
  starMult: number;
  youthMult: number;
  untouchableThresholdPenalty: number;
  tradeBlockDiscount: number;
  fireSaleDiscount: number;
  capReliefBonusPerM: number;
  needMatchBonusRatio: number;
  matchedNeeds: string[];
  untouchableOutNames: string[];
  tradeBlockOutNames: string[];
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function countOwnedPicksLocal(desc: string | undefined): number {
  if (!desc) return 0;
  return desc
    .split(/\s*\|\s*\+\s*|\s+\+\s+/)
    .map((s) => s.trim())
    .filter((seg) => {
      const low = seg.toLowerCase();
      if (!low) return false;
      if (low.startsWith('to ') || low.startsWith('own to ')) return false;
      if (low.includes('forfeited')) return false;
      if (/^\d+\s+most fav .*to\s+/i.test(low)) return false;
      return true;
    }).length;
}

function deriveTeamLiveStance(team: Team, allTeams: Team[]): GmLiveTradeStance {
  const wins = team.wins ?? 0;
  const losses = team.losses ?? 0;
  const gp = wins + losses;
  const dir = team.gm.direction;

  if (gp < 14) {
    if (dir.includes('Contender')) return 'Buyer';
    if (dir.includes('Rebuilder')) return 'Seller';
    return 'Watcher';
  }

  const confTeams = allTeams
    .filter((t) => t.conference === team.conference)
    .sort((a, b) => {
      const pctA = (a.wins ?? 0) / Math.max(1, (a.wins ?? 0) + (a.losses ?? 0));
      const pctB = (b.wins ?? 0) / Math.max(1, (b.wins ?? 0) + (b.losses ?? 0));
      if (pctB !== pctA) return pctB - pctA;
      return (b.pointsFor ?? 0) - (b.pointsAgainst ?? 0) - ((a.pointsFor ?? 0) - (a.pointsAgainst ?? 0));
    });

  const rank = confTeams.findIndex((t) => t.id === team.id) + 1;
  const winPct = wins / Math.max(1, gp);

  if ((confTeams.length >= 10 && rank <= 5 && winPct >= 0.5) || winPct >= 0.56) return 'Buyer';
  if (((confTeams.length >= 10 && rank >= 11) || winPct <= 0.41) && !dir.includes('Dynasty')) return 'Seller';
  if (dir.includes('Rebuilder') && winPct < 0.48) return 'Seller';
  if (dir.includes('Contender') && winPct >= 0.48) return 'Buyer';
  return 'Watcher';
}

function countFutureFirstRoundPicks(team: Team, seasonStartYear: number): number {
  let count = 0;
  for (let y = seasonStartYear + 1; y <= seasonStartYear + 7; y++) {
    count += countOwnedPicksLocal(team.picks.firstRound[String(y)]);
  }
  return count;
}

function getConferenceRank(team: Team, allTeams: Team[]): number {
  const conf = allTeams
    .filter((t) => t.conference === team.conference)
    .sort((a, b) => {
      const gpA = a.wins + a.losses;
      const gpB = b.wins + b.losses;
      if (gpA === 0 && gpB === 0) return b.teamOvr - a.teamOvr;
      const pctA = a.wins / Math.max(1, gpA);
      const pctB = b.wins / Math.max(1, gpB);
      if (pctB !== pctA) return pctB - pctA;
      return b.pointsFor - b.pointsAgainst - (a.pointsFor - a.pointsAgainst);
    });
  return Math.max(1, conf.findIndex((t) => t.id === team.id) + 1);
}

function classifyGmArchetype(team: Team, firstRoundCount: number): {
  archetype: AiGmArchetype;
  label: string;
} {
  const dir = team.gm.direction;
  const fin = team.gm.financeStyle;

  if (fin === 'Asset Collector' || firstRoundCount >= 10) {
    return { archetype: 'asset_hoarder', label: '전략적 자산가 (픽 축적)' };
  }
  if (fin === 'Win-Now Spender' && (dir.includes('Contender') || dir.includes('Win-Now'))) {
    return { archetype: 'all_in_aggressor', label: '윈나우 올인형 (공격적 딜)' };
  }
  if (fin === 'Cap Maximizer' || fin === 'Tax Conscious') {
    return { archetype: 'cap_surgeon', label: '캡 유연성 설계자' };
  }
  if (dir.includes('Win-Now') || dir.includes('Dynasty')) {
    return { archetype: 'star_hunter', label: '스타 헌터 (빅딜 선호)' };
  }
  return { archetype: 'balanced_architect', label: '밸런스 아키텍트' };
}

function classifyMarketTier(
  team: Team,
  liveStance: GmLiveTradeStance,
  confRank: number,
  confSize: number
): { tier: TeamMarketTier; label: string } {
  const gp = team.wins + team.losses;
  const winPct = gp > 0 ? team.wins / gp : 0.5;
  const dir = team.gm.direction;

  if (
    (gp >= 14 && (confRank <= 3 || winPct >= 0.6)) ||
    (gp < 14 && (dir.includes('Dynasty') || (dir.includes('Contender') && team.teamOvr >= 82)))
  ) {
    return { tier: 'contender', label: '우승 도전 (All-In)' };
  }
  if (liveStance === 'Buyer' || (gp < 14 && dir.includes('Contender'))) {
    return { tier: 'buyer', label: '바이어 (전력 보강)' };
  }
  if (
    (gp >= 14 && (confRank >= Math.max(11, confSize - 3) || winPct <= 0.36)) ||
    (gp < 14 && dir === 'Rebuilder')
  ) {
    return { tier: 'tanking', label: '리빌딩 / 탱킹' };
  }
  if (liveStance === 'Seller' || dir.includes('Rebuilder') || dir.includes('Retool')) {
    return { tier: 'seller', label: '셀러 (자산 매각)' };
  }
  return { tier: 'buyer', label: '유동적 바이어 / 관망' };
}

function computeTeamNeeds(team: Team, tier: TeamMarketTier): string[] {
  const needs: string[] = [];
  const core = team.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
  const top8 = core.slice(0, 8);

  if (tier === 'tanking' || tier === 'seller') {
    needs.push('미래 1라운드 픽 & 23세 이하 유망주');
  }

  const avgSht = top8.length > 0 ? top8.reduce((s, p) => s + p.ratings.sht, 0) / top8.length : 75;
  if (avgSht < 79) needs.push('외곽 3점 슈터 (SHT 80+)');

  const bestRim = core
    .filter((p) => p.pos.includes('C') || p.pos.includes('PF'))
    .reduce((m, p) => Math.max(m, p.ratings.def), 0);
  if (bestRim < 81) needs.push('림 프로텍터 / 인테리어 빅맨');

  const bestLeadPlaymaker = core
    .filter((p) => p.pos.includes('PG') || p.pos.includes('SG'))
    .reduce((m, p) => Math.max(m, p.ratings.ply), 0);
  if (bestLeadPlaymaker < 82) needs.push('주전 볼핸들러 / 플레이메이커');

  const topWingDef = core
    .filter((p) => p.pos.includes('SF') || p.pos.includes('SG') || p.pos.includes('PF'))
    .reduce((m, p) => Math.max(m, p.ratings.def), 0);
  if (topWingDef < 82) needs.push('3&D 윙 수비수');

  const benchAvg =
    core.slice(5, 9).reduce((s, p) => s + p.ovr, 0) / Math.max(1, core.slice(5, 9).length);
  if ((tier === 'contender' || tier === 'buyer') && benchAvg < 75.5) {
    needs.push('즉시전력 벤치 뎁스 보강');
  }

  if (needs.length === 0) {
    needs.push(tier === 'contender' ? '플레이오프 맞춤형 로테이션 뎁스' : '만기 계약 및 캡 유연성');
  }
  return needs.slice(0, 3);
}

function computeCapFlexibility(
  team: Team,
  cba: CBAConfig,
  firstRoundPickCount: number
): TeamCapFlexibilitySummary {
  const capRoom = cba.salaryCap - team.payroll;
  const taxRoom = cba.luxuryTax - team.payroll;
  const secondApronRoom = cba.secondApron - team.payroll;

  if (team.payroll >= cba.secondApron) {
    return {
      label: '2nd Apron 압박',
      badgeClass: 'badge-red',
      detailText: `2차 에이프런 초과 (+${formatMillionsShort(team.payroll - cba.secondApron)})`,
      gaugePct: 12,
      firstRoundPickCount,
    };
  }
  if (team.payroll >= cba.firstApron) {
    return {
      label: '타이트',
      badgeClass: 'badge-red',
      detailText: `2nd Apron까지 ${formatMillionsShort(secondApronRoom)} 여유`,
      gaugePct: 28,
      firstRoundPickCount,
    };
  }
  if (team.payroll >= cba.luxuryTax) {
    return {
      label: '타이트',
      badgeClass: 'badge-amber',
      detailText: `사치세 초과 (+${formatMillionsShort(team.payroll - cba.luxuryTax)})`,
      gaugePct: 44,
      firstRoundPickCount,
    };
  }
  if (capRoom >= 14_000_000) {
    return {
      label: '매우 여유',
      badgeClass: 'badge-green',
      detailText: `캡스페이스 ${formatMillionsShort(capRoom)} 가용`,
      gaugePct: 92,
      firstRoundPickCount,
    };
  }
  if (capRoom >= 0) {
    return {
      label: '여유',
      badgeClass: 'badge-green',
      detailText: `캡스페이스 ${formatMillionsShort(capRoom)} 가용`,
      gaugePct: 78,
      firstRoundPickCount,
    };
  }
  return {
    label: '보통',
    badgeClass: 'badge-sky',
    detailText: `사치세까지 ${formatMillionsShort(taxRoom)} 여유`,
    gaugePct: 62,
    firstRoundPickCount,
  };
}

/**
 * Builds the live AI GM Tendency & Trade Market Intelligence profile for a single franchise.
 * Works seamlessly for 20..36 team leagues including Expansion teams.
 */
export function buildTeamGmProfile(
  team: Team,
  allTeams: Team[],
  cba: CBAConfig,
  seasonStartYear = 2026,
  fireSaleTeamIds?: string[]
): TeamGmIntelligenceProfile {
  const isFireSale =
    Boolean(fireSaleTeamIds?.includes(team.id)) ||
    team.gm.tradeStance.includes('파이어세일');
  const liveStance: GmLiveTradeStance = isFireSale ? 'Seller' : deriveTeamLiveStance(team, allTeams);
  const confSize = allTeams.filter((t) => t.conference === team.conference).length;
  const confRank = getConferenceRank(team, allTeams);
  const firstRoundPickCount = countFutureFirstRoundPicks(team, seasonStartYear);
  const { archetype, label: gmArchetypeLabel } = classifyGmArchetype(team, firstRoundPickCount);
  const rawTier = classifyMarketTier(team, liveStance, confRank, confSize);
  const marketTier: TeamMarketTier = isFireSale ? 'seller' : rawTier.tier;
  const marketTierLabel = isFireSale ? '🔥 긴급 파이어세일' : rawTier.label;

  // Compute Win-Now vs Future-Picks orientation scores (5..98)
  const gp = team.wins + team.losses;
  const winPct = gp > 0 ? team.wins / gp : 0.5;
  let winNowScore = 52;
  let futurePicksScore = 48;

  if (marketTier === 'contender') {
    winNowScore = 84 + Math.min(12, Math.max(0, team.teamOvr - 80) * 2);
    futurePicksScore = 18;
  } else if (marketTier === 'buyer') {
    winNowScore = 66 + Math.round((winPct - 0.45) * 28);
    futurePicksScore = 38;
  } else if (marketTier === 'seller') {
    winNowScore = 34;
    futurePicksScore = 74;
  } else {
    // tanking
    winNowScore = 14;
    futurePicksScore = 92;
  }

  if (archetype === 'asset_hoarder') {
    futurePicksScore = Math.max(futurePicksScore, 74);
  } else if (archetype === 'all_in_aggressor') {
    winNowScore = Math.min(96, winNowScore + 8);
    futurePicksScore = Math.max(8, futurePicksScore - 10);
  } else if (archetype === 'cap_surgeon') {
    futurePicksScore = Math.min(95, futurePicksScore + 6);
  }

  winNowScore = clamp(winNowScore, 8, 96);
  futurePicksScore = clamp(futurePicksScore, 6, 96);

  // Untouchable Franchise Cornerstones (up to 2 players)
  const nonTw = team.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
  const untouchables = nonTw
    .filter(
      (p) =>
        p.contract.toUpperCase().includes('NTC') ||
        (p.ovr >= 90 && p.age <= 34) ||
        (p.ovr >= 85 && p.age <= 25) ||
        (marketTier === 'tanking' && p.ovr >= 80 && p.age <= 22)
    )
    .slice(0, 2);
  const untouchableIds = new Set(untouchables.map((p) => p.id));

  // Trade Block Targets tailored to market tier
  const tradeBlockCandidates = nonTw.filter((p) => !untouchableIds.has(p.id) && p.ovr >= 73);
  const tradeBlockTargets: GmTradeBlockTarget[] = [];

  if (marketTier === 'tanking' || marketTier === 'seller') {
    for (const p of tradeBlockCandidates
      .filter((x) => x.age >= 25 || x.isExpiring || x.salary >= 14_000_000)
      .slice(0, 3)) {
      tradeBlockTargets.push({
        player: p,
        reason: p.isExpiring ? '만기 계약 매각' : p.age >= 29 ? '베테랑 픽 전환 매물' : '리빌딩 자산 전환',
      });
    }
  } else if (marketTier === 'contender') {
    for (const p of tradeBlockCandidates
      .filter((x) => x.isExpiring || (x.salary >= 8_000_000 && x.ovr < 82) || x.age <= 22)
      .sort((a, b) => b.salary - a.salary)
      .slice(0, 2)) {
      tradeBlockTargets.push({
        player: p,
        reason: p.age <= 22 ? '즉시전력 업그레이드 카드' : '샐러리 매칭/업그레이드 자원',
      });
    }
  } else {
    for (const p of tradeBlockCandidates
      .filter((x) => x.isExpiring || x.age >= 27)
      .slice(0, 2)) {
      tradeBlockTargets.push({
        player: p,
        reason: p.isExpiring ? '만기 계약 유동 매물' : '로스터 재편 매물',
      });
    }
  }

  const teamNeeds = computeTeamNeeds(team, marketTier);
  const capFlexibility = computeCapFlexibility(team, cba, firstRoundPickCount);

  // Quantitative valuation multipliers used directly by tradeEngine.ts
  const pickValuationMult = Number(
    (
      0.86 +
      (futurePicksScore / 100) * 0.44 +
      (archetype === 'asset_hoarder' ? 0.08 : 0) -
      (archetype === 'all_in_aggressor' ? 0.06 : 0)
    ).toFixed(2)
  );
  const starValuationMult = Number(
    (
      0.92 +
      (winNowScore / 100) * 0.24 +
      (archetype === 'star_hunter' || archetype === 'all_in_aggressor' ? 0.05 : 0)
    ).toFixed(2)
  );
  const youthValuationMult = Number(
    (0.9 + (futurePicksScore / 100) * 0.36).toFixed(2)
  );
  const capReliefPriority =
    team.payroll >= cba.secondApron
      ? 95
      : team.payroll >= cba.firstApron
        ? 78
        : team.payroll >= cba.luxuryTax
          ? 64
          : archetype === 'cap_surgeon'
            ? 55
            : 25;

  const aggressiveness = clamp(
    55 +
      (archetype === 'all_in_aggressor' || archetype === 'star_hunter' ? 22 : 0) +
      (marketTier === 'tanking' ? 14 : marketTier === 'contender' ? 10 : 0) -
      (archetype === 'balanced_architect' ? 6 : 0),
    30,
    94
  );

  const gmSummaryNote =
    team.gm.tradeStance ||
    (marketTier === 'contender'
      ? '우승 올인 노선 — 미래 픽을 활용해 즉시전력 스타·롤플레이어 보강 추진'
      : marketTier === 'tanking'
        ? '장기 리빌딩 노선 — 베테랑 매각 후 1라운드 픽·유망주 극대화'
        : marketTier === 'seller'
          ? '유연한 셀러 — 만기 계약 및 베테랑 매각 협상 개방'
          : '플레이오프 도약 노선 — 팀 니즈 충족 시 합리적 바이어 전환');

  return {
    teamId: team.id,
    teamAbbr: team.abbr,
    teamName: team.name,
    conference: team.conference,
    confRank,
    wins: team.wins,
    losses: team.losses,
    teamOvr: team.teamOvr,
    primaryColor: team.colors.primary,
    gmName: team.gm.name,
    gmDirection: team.gm.direction,
    financeStyle: team.gm.financeStyle,
    gmArchetype: archetype,
    gmArchetypeLabel,
    gmSummaryNote,
    marketTier,
    marketTierLabel,
    liveStance,
    isFireSale,
    winNowScore,
    futurePicksScore,
    aggressiveness,
    pickValuationMult,
    starValuationMult,
    youthValuationMult,
    capReliefPriority,
    untouchables,
    tradeBlockTargets,
    teamNeeds,
    capFlexibility,
  };
}

export function buildLeagueGmProfiles(
  teams: Team[],
  cba: CBAConfig,
  seasonStartYear = 2026,
  fireSaleTeamIds?: string[]
): {
  profiles: TeamGmIntelligenceProfile[];
  overview: LeagueMarketOverview;
} {
  const profiles = teams
    .map((t) => buildTeamGmProfile(t, teams, cba, seasonStartYear, fireSaleTeamIds))
    .sort((a, b) => Number(b.isFireSale) - Number(a.isFireSale) || b.winNowScore - a.winNowScore || b.teamOvr - a.teamOvr);

  const contenderCount = profiles.filter((p) => p.marketTier === 'contender').length;
  const buyerCount = profiles.filter((p) => p.marketTier === 'buyer').length;
  const sellerCount = profiles.filter((p) => p.marketTier === 'seller').length;
  const tankingCount = profiles.filter((p) => p.marketTier === 'tanking').length;
  const activeMarketTeams = profiles.filter((p) => p.aggressiveness >= 60).length;
  const tradeBlockTotal = profiles.reduce((s, p) => s + p.tradeBlockTargets.length, 0);

  const activityLevelLabel: LeagueMarketOverview['activityLevelLabel'] =
    activeMarketTeams >= Math.ceil(teams.length * 0.55)
      ? '매우 활발'
      : activeMarketTeams >= Math.ceil(teams.length * 0.35)
        ? '활발'
        : '보통';

  return {
    profiles,
    overview: {
      totalTeams: teams.length,
      contenderCount,
      buyerCount,
      sellerCount,
      tankingCount,
      activeMarketTeams,
      tradeBlockTotal,
      activityLevelLabel,
    },
  };
}

/**
 * Evaluates how a proposed set of incoming/outgoing players interacts with an AI GM's
 * live untouchables, trade block, team needs, and financial style.
 */
export function computeGmTradeModifiers(
  profile: TeamGmIntelligenceProfile,
  inPlayers: Player[],
  outPlayers: Player[]
): GmTradeNegotiationModifiers {
  const untouchableIds = new Set(profile.untouchables.map((p) => p.id));
  const blockIds = new Set(profile.tradeBlockTargets.map((b) => b.player.id));

  const untouchableOutNames = outPlayers
    .filter((p) => untouchableIds.has(p.id))
    .map((p) => p.name);
  const tradeBlockOutNames = outPlayers
    .filter((p) => blockIds.has(p.id))
    .map((p) => p.name);

  const matchedNeeds: string[] = [];
  for (const need of profile.teamNeeds) {
    if (
      need.includes('3점') &&
      inPlayers.some((p) => p.ratings.sht >= 81)
    ) {
      matchedNeeds.push('외곽 3점 슈터');
    } else if (
      need.includes('림 프로텍터') &&
      inPlayers.some((p) => (p.pos.includes('C') || p.pos.includes('PF')) && p.ratings.def >= 80)
    ) {
      matchedNeeds.push('림 프로텍터 빅맨');
    } else if (
      need.includes('볼핸들러') &&
      inPlayers.some((p) => p.ratings.ply >= 81)
    ) {
      matchedNeeds.push('플레이메이커');
    } else if (
      need.includes('3&D') &&
      inPlayers.some((p) => p.ratings.def >= 81 && p.ratings.sht >= 78)
    ) {
      matchedNeeds.push('3&D 윙 수비수');
    } else if (
      need.includes('유망주') &&
      inPlayers.some((p) => p.age <= 23 && p.ovr >= 74)
    ) {
      matchedNeeds.push('23세 이하 유망주');
    } else if (
      need.includes('벤치') &&
      inPlayers.some((p) => p.ovr >= 77)
    ) {
      matchedNeeds.push('즉시전력 뎁스');
    }
  }

  // Keep modifiers realistic and balanced so existing trades don't break
  const needMatchBonusRatio = Math.min(0.14, matchedNeeds.length * 0.06);
  const untouchableThresholdPenalty = untouchableOutNames.length > 0 ? 0.14 : 0;
  const tradeBlockDiscount =
    tradeBlockOutNames.length > 0 && untouchableOutNames.length === 0 ? 0.04 : 0;
  const fireSaleDiscount =
    profile.isFireSale && untouchableOutNames.length === 0 && outPlayers.length > 0 ? 0.07 : 0;
  const capReliefBonusPerM =
    profile.capReliefPriority >= 75 ? 11 : profile.capReliefPriority >= 55 ? 8 : 5;

  return {
    pickMult: profile.pickValuationMult,
    starMult: profile.starValuationMult,
    youthMult: profile.youthValuationMult,
    untouchableThresholdPenalty,
    tradeBlockDiscount,
    fireSaleDiscount,
    capReliefBonusPerM,
    needMatchBonusRatio,
    matchedNeeds,
    untouchableOutNames,
    tradeBlockOutNames,
  };
}

export function buildInitialStanceMap(teams: Team[]): Record<string, GmLiveTradeStance> {
  const map: Record<string, GmLiveTradeStance> = {};
  for (const t of teams) {
    map[t.id] = deriveTeamLiveStance(t, teams);
  }
  return map;
}

export interface PivotWatchlistEntry {
  teamId: string;
  teamAbbr: string;
  teamName: string;
  gmName: string;
  primaryColor: string;
  riskLabel: string;
  riskReason: string;
  keyVetName: string;
  keyVetOvr: number;
}

/**
 * Highlights 3-4 bubble/high-payroll AI franchises most vulnerable to a mid-season Seller / Fire-Sale pivot
 * so the GM can monitor future targets even before regular-season shifts trigger.
 */
export function computePivotWatchlist(
  teams: Team[],
  cba: CBAConfig,
  userTeamId: string | null,
  fireSaleTeamIds: string[] = []
): PivotWatchlistEntry[] {
  const fsSet = new Set(fireSaleTeamIds);
  const scored: { score: number; entry: PivotWatchlistEntry }[] = [];

  for (const t of teams) {
    if (t.id === userTeamId || fsSet.has(t.id)) continue;
    const stance = deriveTeamLiveStance(t, teams);
    if (stance === 'Seller') continue;

    const gp = t.wins + t.losses;
    const winPct = gp > 0 ? t.wins / gp : 0.5;
    const injuredStar = t.players.find(
      (p) => !p.isTwoWay && p.ovr >= 84 && p.injury && p.injury.gamesOut >= 8
    );
    const vets = t.players
      .filter(
        (p) =>
          !p.isTwoWay &&
          p.ovr >= 78 &&
          (p.age >= 28 || p.isExpiring) &&
          !p.contract.toUpperCase().includes('NTC')
      )
      .sort((a, b) => b.ovr - a.ovr);
    const keyVet = vets[0];
    if (!keyVet) continue;

    let riskScore = 0;
    const reasons: string[] = [];
    if (injuredStar) {
      riskScore += 35;
      reasons.push(`에이스 ${injuredStar.name} 부상(${injuredStar.injury!.gamesOut}G)`);
    }
    if (gp >= 8 && winPct < 0.48) {
      riskScore += 30;
      reasons.push(`부진한 성적(${t.wins}승 ${t.losses}패)`);
    }
    if (t.streak <= -3) {
      riskScore += 18;
      reasons.push(`${Math.abs(t.streak)}연패 슬럼프`);
    }
    if (t.payroll >= cba.luxuryTax) {
      riskScore += 16;
      reasons.push('사치세 압박');
    }
    if (t.gm.direction.includes('Play-In') || t.gm.direction.includes('Retool')) {
      riskScore += 14;
      reasons.push('플레이인 경계 노선');
    }

    if (riskScore >= 14) {
      scored.push({
        score: riskScore,
        entry: {
          teamId: t.id,
          teamAbbr: t.abbr,
          teamName: t.name,
          gmName: t.gm.name,
          primaryColor: t.colors.primary,
          riskLabel: riskScore >= 40 ? '전환 임박 (높음)' : '주시 대상 (보통)',
          riskReason: reasons.slice(0, 2).join(' · '),
          keyVetName: keyVet.name,
          keyVetOvr: keyVet.ovr,
        },
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.entry);
}

/**
 * Pure detector for Mid-Season AI Franchise Market Pivots (Fire-Sale / Injury Retool / Seller Pivot / Buyer Surge).
 * Compares live records, losing streaks, major star injuries, and standings rank against prior stances,
 * mutating pivoted AI teams' `gm.tradeStance` on a cloned teams array and emitting Inbox briefings,
 * Breaking War Room rumors, and Activity Logs.
 */
export function detectMidSeasonMarketShifts(params: {
  teams: Team[];
  userTeamId: string | null;
  cba: CBAConfig;
  currentDate: string;
  seasonStartYear: number;
  lastKnownStances?: Record<string, GmLiveTradeStance>;
  existingShifts?: MarketShiftEvent[];
  existingFireSaleTeamIds?: string[];
}): {
  teams: Team[];
  lastKnownStances: Record<string, GmLiveTradeStance>;
  marketShifts: MarketShiftEvent[];
  fireSaleTeamIds: string[];
  newShifts: MarketShiftEvent[];
  newFireSaleTeamIds: string[];
  inboxMessages: InboxMessage[];
  rumors: DeadlineRumorItem[];
  logs: ActivityLog[];
} {
  const { userTeamId, cba, currentDate, seasonStartYear } = params;
  const nextTeams = params.teams.map((t) => ({ ...t, gm: { ...t.gm } }));
  const prevStances: Record<string, GmLiveTradeStance> =
    params.lastKnownStances && Object.keys(params.lastKnownStances).length > 0
      ? { ...params.lastKnownStances }
      : buildInitialStanceMap(nextTeams);

  const existingShifts = params.existingShifts ? [...params.existingShifts] : [];
  const fireSaleSet = new Set<string>(params.existingFireSaleTeamIds ?? []);
  const newShifts: MarketShiftEvent[] = [];
  const newFireSaleTeamIds: string[] = [];
  const inboxMessages: InboxMessage[] = [];
  const rumors: DeadlineRumorItem[] = [];
  const logs: ActivityLog[] = [];

  const deadlineDate = `${seasonStartYear + 1}-02-05`;
  const regularSeasonActive = currentDate >= `${seasonStartYear}-11-10` && currentDate <= deadlineDate;

  if (!regularSeasonActive) {
    return {
      teams: nextTeams,
      lastKnownStances: prevStances,
      marketShifts: existingShifts,
      fireSaleTeamIds: [...fireSaleSet],
      newShifts,
      newFireSaleTeamIds,
      inboxMessages,
      rumors,
      logs,
    };
  }

  for (const team of nextTeams) {
    if (team.id === userTeamId) continue;

    const gp = team.wins + team.losses;
    const winPct = gp > 0 ? team.wins / gp : 0.5;
    const confRank = getConferenceRank(team, nextTeams);
    const prevStance = prevStances[team.id] ?? deriveTeamLiveStance(team, nextTeams);
    const liveStance = deriveTeamLiveStance(team, nextTeams);

    // Check major injury to a top star (OVR >= 85, out 15+ games or season)
    const injuredStar = team.players.find(
      (p) =>
        !p.isTwoWay &&
        p.ovr >= 85 &&
        p.injury &&
        (p.injury.severity === 'season' || p.injury.gamesOut >= 15)
    );

    const alreadyHadShift = existingShifts.some((s) => s.teamId === team.id);
    const alreadyFireSale = fireSaleSet.has(team.id);

    let shiftType: MarketShiftType | null = null;
    let triggerReason = '';
    let effectiveNewStance: GmLiveTradeStance = liveStance;
    let discountPct = 0;

    // 1) Injury Retool: Contender/Buyer loses core star to major injury while struggling below .500
    if (
      !alreadyFireSale &&
      injuredStar &&
      gp >= 10 &&
      prevStance !== 'Seller' &&
      winPct < 0.5
    ) {
      shiftType = 'injury_retool';
      effectiveNewStance = 'Seller';
      discountPct = 7;
      triggerReason = `에이스 ${injuredStar.name}(OVR ${injuredStar.ovr}) 장기 부상 (${injuredStar.injury!.gamesOut}경기 결장) + ${team.wins}승 ${team.losses}패`;
    }
    // 2) Fire Sale: Buyer/Watcher collapses into Seller with severe slide or bottom standing
    else if (
      !alreadyFireSale &&
      gp >= 14 &&
      prevStance !== 'Seller' &&
      (liveStance === 'Seller' || (winPct <= 0.39 && confRank >= 11))
    ) {
      shiftType = 'fire_sale';
      effectiveNewStance = 'Seller';
      discountPct = 8;
      triggerReason =
        team.streak <= -4
          ? `최근 ${Math.abs(team.streak)}연패 추락 · ${team.conference === 'East' ? '동부' : '서부'} ${confRank}위 (${team.wins}승 ${team.losses}패)`
          : `${team.conference === 'East' ? '동부' : '서부'} ${confRank}위 부진 (${team.wins}승 ${team.losses}패 · 승률 ${(winPct * 100).toFixed(1)}%)`;
    }
    // 3) Seller Pivot: Watcher falls to Seller
    else if (
      !alreadyHadShift &&
      gp >= 16 &&
      prevStance === 'Watcher' &&
      liveStance === 'Seller'
    ) {
      shiftType = 'seller_pivot';
      effectiveNewStance = 'Seller';
      discountPct = 5;
      triggerReason = `플레이인권 이탈 (${team.conference === 'East' ? '동부' : '서부'} ${confRank}위 · ${team.wins}승 ${team.losses}패)`;
    }
    // 4) Buyer Surge: Watcher/Seller surges into top 6 contender contention!
    else if (
      !alreadyHadShift &&
      gp >= 16 &&
      prevStance !== 'Buyer' &&
      liveStance === 'Buyer' &&
      confRank <= 6 &&
      winPct >= 0.56
    ) {
      shiftType = 'buyer_surge';
      effectiveNewStance = 'Buyer';
      discountPct = 0;
      triggerReason = `시즌 돌풍 (${team.conference === 'East' ? '동부' : '서부'} ${confRank}위 · ${team.wins}승 ${team.losses}패 · 승률 ${(winPct * 100).toFixed(1)}%)`;
    }

    prevStances[team.id] = effectiveNewStance;

    if (!shiftType) continue;

    // Limit breaking shift spam per single sim step (max 2 new shifts per advance call)
    if (newShifts.length >= 2) continue;

    // Pick newly featured tradable veterans or core targets
    const featuredPlayers = team.players
      .filter(
        (p) =>
          !p.isTwoWay &&
          p.ovr >= 75 &&
          !p.contract.toUpperCase().includes('NTC') &&
          !(p.ovr >= 91 && p.age <= 30) &&
          (shiftType === 'buyer_surge' ? p.age <= 24 || p.isExpiring : p.age >= 26 || p.isExpiring)
      )
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 3)
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        pos: p.pos,
        ovr: p.ovr,
        salary: p.salary,
      }));

    if (shiftType === 'fire_sale' || shiftType === 'injury_retool') {
      fireSaleSet.add(team.id);
      newFireSaleTeamIds.push(team.id);
      team.gm.tradeStance = `🔥 긴급 파이어세일 (${triggerReason})`;
    } else if (shiftType === 'seller_pivot') {
      team.gm.tradeStance = `셀러 전환 (베테랑·만기 계약 매각 개방)`;
    } else if (shiftType === 'buyer_surge') {
      team.gm.tradeStance = `바이어 급부상 (플레이오프 상위권 올인 보강)`;
    }

    const featuredStr =
      featuredPlayers.length > 0
        ? featuredPlayers.map((fp) => `${fp.name}(${fp.pos}·OVR ${fp.ovr}·${formatMillions(fp.salary)})`).join(', ')
        : '주요 로테이션 베테랑 및 만기 계약 자원';

    const headline =
      shiftType === 'fire_sale'
        ? `🔥 [긴급 파이어세일] ${team.name}(${team.abbr}), 우승 도전 포기 → 베테랑 전면 매각 선언!`
        : shiftType === 'injury_retool'
          ? `🚨 [에이스 부상·셀러 선회] ${team.name}(${team.abbr}), ${injuredStar?.name ?? '핵심 스타'} 부상 여파로 파이어세일 돌입`
          : shiftType === 'seller_pivot'
            ? `📉 [셀러 전환 속보] ${team.name}(${team.abbr}), 관망 기조 접고 트레이드 블록 개방`
            : `🚀 [바이어 급부상] ${team.name}(${team.abbr}), 깜짝 상위권 돌풍으로 데드라인 공격적 매수 선언!`;

    const evt: MarketShiftEvent = {
      id: `shift-${currentDate}-${team.id}-${shiftType}`,
      date: currentDate,
      teamId: team.id,
      teamAbbr: team.abbr,
      teamName: team.name,
      gmName: team.gm.name,
      type: shiftType,
      prevStance,
      newStance: effectiveNewStance,
      triggerReason,
      headline,
      featuredPlayers,
      discountPct,
    };

    newShifts.push(evt);
    existingShifts.unshift(evt);

    rumors.unshift({
      id: `rumor-shift-${evt.id}`,
      date: currentDate,
      urgency: shiftType === 'fire_sale' || shiftType === 'injury_retool' ? 'breaking' : 'hot',
      reporter: 'Shams Charania (ESPN)',
      headline,
      detail: `${team.gm.name} 단장이 ${triggerReason} 여파로 노선을 [${prevStance} → ${effectiveNewStance}]로 급선회했습니다. 주요 시장 매물: ${featuredStr}.${discountPct > 0 ? ` (긴급 매각 할인 -${discountPct}% 적용)` : ''}`,
      involvedTeams: [team.id],
    });

    inboxMessages.unshift({
      id: `msg-shift-${evt.id}`,
      date: currentDate,
      category: 'media',
      senderName: 'Shams Charania · NBA 트레이드 속보',
      senderRole: 'League Market Alert',
      subject: headline,
      body:
        `${team.name}(${team.abbr} · GM ${team.gm.name})이 시즌 중 프런트 노선을 [${prevStance} → ${effectiveNewStance}]로 전격 변경했습니다.\n\n` +
        `• 전환 배경: ${triggerReason}\n` +
        `• 구단 페이롤 현황: ${formatMillions(team.payroll)} (사치세 기준 ${formatMillions(cba.luxuryTax)})\n` +
        `• 신규 트레이드 블록 주목 자원: ${featuredStr}\n` +
        (discountPct > 0
          ? `• 협상 어드밴티지: 파이어세일 긴급 매각 할인(-${discountPct}%)이 트레이드 머신에 즉시 적용됩니다!\n\n`
          : `• 시장 영향: ${team.abbr}이 미래 픽을 활용해 즉시전력 영입 경쟁에 가세했습니다.\n\n`) +
        `[트레이드 & 바이아웃 → AI 단장 성향 센터 / 트레이드 머신]에서 바로 협상을 시작하세요.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'trade',
      quickLinkLabel: `${team.abbr} 트레이드 시장 확인`,
    });

    logs.unshift({
      id: `log-shift-${evt.id}`,
      date: currentDate,
      type: 'trade',
      message: `${headline} — ${triggerReason}`,
    });
  }

  return {
    teams: nextTeams,
    lastKnownStances: prevStances,
    marketShifts: existingShifts.slice(0, 12),
    fireSaleTeamIds: [...fireSaleSet],
    newShifts,
    newFireSaleTeamIds,
    inboxMessages,
    rumors,
    logs,
  };
}

