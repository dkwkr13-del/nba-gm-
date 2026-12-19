import type {
  BusinessDealOption,
  CBAConfig,
  MonthlyCashFlowItem,
  Team,
  TeamBusinessState,
} from '../../types/game';
import { countTaxpayerSeasonsLast4, isRepeaterTaxpayer } from './cbaRulesEngine';

interface MarketMeta {
  arenaName: string;
  capacity: number;
  tier: 'mega' | 'large' | 'mid' | 'small';
  label: string;
  multiplier: number;
  baseValuationB: number;
}

const TEAM_MARKET_PROFILES: Record<string, MarketMeta> = {
  LAL: { arenaName: 'Crypto.com Arena', capacity: 18997, tier: 'mega', label: '메가 마켓 (LA)', multiplier: 1.38, baseValuationB: 7.4 },
  NYK: { arenaName: 'Madison Square Garden', capacity: 19812, tier: 'mega', label: '메가 마켓 (뉴욕)', multiplier: 1.40, baseValuationB: 8.1 },
  GSW: { arenaName: 'Chase Center', capacity: 18064, tier: 'mega', label: '메가 마켓 (샌프란시스코)', multiplier: 1.42, baseValuationB: 8.8 },
  BOS: { arenaName: 'TD Garden', capacity: 19156, tier: 'mega', label: '메가 마켓 (보스턴)', multiplier: 1.28, baseValuationB: 6.2 },
  CHI: { arenaName: 'United Center', capacity: 20917, tier: 'mega', label: '메가 마켓 (시카고)', multiplier: 1.22, baseValuationB: 5.5 },
  LAC: { arenaName: 'Intuit Dome', capacity: 18000, tier: 'mega', label: '메가 마켓 (LA)', multiplier: 1.24, baseValuationB: 5.8 },
  BKN: { arenaName: 'Barclays Center', capacity: 17732, tier: 'mega', label: '메가 마켓 (브루클린)', multiplier: 1.20, baseValuationB: 5.3 },
  DAL: { arenaName: 'American Airlines Center', capacity: 19200, tier: 'large', label: '대형 마켓 (댈러스)', multiplier: 1.16, baseValuationB: 5.1 },
  HOU: { arenaName: 'Toyota Center', capacity: 18055, tier: 'large', label: '대형 마켓 (휴스턴)', multiplier: 1.14, baseValuationB: 5.0 },
  MIA: { arenaName: 'Kaseya Center', capacity: 19600, tier: 'large', label: '대형 마켓 (마이애미)', multiplier: 1.16, baseValuationB: 4.8 },
  PHI: { arenaName: 'Wells Fargo Center', capacity: 20478, tier: 'large', label: '대형 마켓 (필라델피아)', multiplier: 1.14, baseValuationB: 4.9 },
  TOR: { arenaName: 'Scotiabank Arena', capacity: 19800, tier: 'large', label: '대형 마켓 (토론토)', multiplier: 1.15, baseValuationB: 4.7 },
  PHX: { arenaName: 'Footprint Center', capacity: 17071, tier: 'large', label: '대형 마켓 (피닉스)', multiplier: 1.12, baseValuationB: 4.6 },
  ATL: { arenaName: 'State Farm Arena', capacity: 16888, tier: 'large', label: '대형 마켓 (애틀랜타)', multiplier: 1.08, baseValuationB: 4.2 },
  WAS: { arenaName: 'Capital One Arena', capacity: 20356, tier: 'large', label: '대형 마켓 (워싱턴)', multiplier: 1.06, baseValuationB: 4.3 },
  SEA: { arenaName: 'Climate Pledge Arena', capacity: 18300, tier: 'large', label: '대형 마켓 (시애틀)', multiplier: 1.18, baseValuationB: 4.8 },
  LVA: { arenaName: 'T-Mobile Arena', capacity: 18500, tier: 'large', label: '글로벌 마켓 (라스베이거스)', multiplier: 1.22, baseValuationB: 5.2 },
  MEX: { arenaName: 'Arena CDMX', capacity: 20500, tier: 'large', label: '초대형 마켓 (멕시코시티)', multiplier: 1.15, baseValuationB: 4.5 },
  DEN: { arenaName: 'Ball Arena', capacity: 19520, tier: 'mid', label: '중형 마켓 (덴버)', multiplier: 1.04, baseValuationB: 4.1 },
  MIN: { arenaName: 'Target Center', capacity: 18798, tier: 'mid', label: '중형 마켓 (미네소타)', multiplier: 1.00, baseValuationB: 3.7 },
  CLE: { arenaName: 'Rocket Mortgage FieldHouse', capacity: 19432, tier: 'mid', label: '중형 마켓 (클리블랜드)', multiplier: 1.02, baseValuationB: 4.0 },
  DET: { arenaName: 'Little Caesars Arena', capacity: 20332, tier: 'mid', label: '중형 마켓 (디트로이트)', multiplier: 0.98, baseValuationB: 3.8 },
  ORL: { arenaName: 'Kia Center', capacity: 18846, tier: 'mid', label: '중형 마켓 (올랜도)', multiplier: 1.00, baseValuationB: 3.9 },
  SAC: { arenaName: 'Golden 1 Center', capacity: 17608, tier: 'mid', label: '중형 마켓 (새크라멘토)', multiplier: 1.02, baseValuationB: 3.9 },
  POR: { arenaName: 'Moda Center', capacity: 19393, tier: 'mid', label: '중형 마켓 (포틀랜드)', multiplier: 0.98, baseValuationB: 3.7 },
  IND: { arenaName: 'Gainbridge Fieldhouse', capacity: 17274, tier: 'mid', label: '중형 마켓 (인디애나)', multiplier: 0.96, baseValuationB: 3.7 },
  CHA: { arenaName: 'Spectrum Center', capacity: 19077, tier: 'mid', label: '중형 마켓 (샬럿)', multiplier: 0.95, baseValuationB: 3.5 },
  SAS: { arenaName: 'Frost Bank Center', capacity: 18418, tier: 'mid', label: '중형 마켓 (샌안토니오)', multiplier: 1.04, baseValuationB: 4.1 },
  OKC: { arenaName: 'Paycom Center', capacity: 18203, tier: 'small', label: '스몰 마켓 (오클라호마시티)', multiplier: 0.95, baseValuationB: 3.8 },
  MIL: { arenaName: 'Fiserv Forum', capacity: 17341, tier: 'small', label: '스몰 마켓 (밀워키)', multiplier: 0.96, baseValuationB: 4.0 },
  MEM: { arenaName: 'FedExForum', capacity: 17794, tier: 'small', label: '스몰 마켓 (멤피스)', multiplier: 0.90, baseValuationB: 3.2 },
  NOP: { arenaName: 'Smoothie King Center', capacity: 16867, tier: 'small', label: '스몰 마켓 (뉴올리언스)', multiplier: 0.90, baseValuationB: 3.3 },
  UTA: { arenaName: 'Delta Center', capacity: 18206, tier: 'small', label: '스몰 마켓 (유타)', multiplier: 0.93, baseValuationB: 3.6 },
};

export function getTeamMarketProfile(team: Team): MarketMeta {
  return (
    TEAM_MARKET_PROFILES[team.id] ?? {
      arenaName: `${team.name} Arena`,
      capacity: 18500,
      tier: 'mid',
      label: '중형 마켓',
      multiplier: 1.0,
      baseValuationB: 3.8,
    }
  );
}

/**
 * 2026-27 NBA CBA progressive luxury tax calculator.
 * Brackets (each $5M above luxuryTax): 1.50x, 1.75x, 2.50x, 3.25x, 3.75x + 0.50x per $5M.
 * Repeater tax adds +$1.00 per dollar in every bracket.
 */
export function computeProgressiveLuxuryTax(
  payroll: number,
  luxuryTaxThreshold: number,
  isRepeater = false
): number {
  const excess = payroll - luxuryTaxThreshold;
  if (excess <= 0) return 0;

  const baseRates = [1.5, 1.75, 2.5, 3.25, 3.75, 4.25, 4.75, 5.25];
  const step = 5_000_000;
  let remaining = excess;
  let tax = 0;
  let bracketIdx = 0;

  while (remaining > 0) {
    const chunk = Math.min(step, remaining);
    const rate =
      (baseRates[bracketIdx] ?? 5.25 + (bracketIdx - baseRates.length + 1) * 0.5) +
      (isRepeater ? 1.0 : 0);
    tax += chunk * rate;
    remaining -= chunk;
    bracketIdx += 1;
  }

  return Math.round(tax);
}

export function buildBusinessDealOffers(team: Team, multiplier: number): {
  tvOffers: BusinessDealOption[];
  sponsorOffers: BusinessDealOption[];
} {
  const m = multiplier;
  const tvOffers: BusinessDealOption[] = [
    {
      id: `tv-stable-${team.id}`,
      category: 'tv',
      partnerName: '지역 스포츠 네트워크 (RSN 표준)',
      tierLabel: '안정형 장기',
      annualValue: Math.round(34_000_000 * m),
      years: 4,
      winBonusPerWin: 120_000,
      description: '안정적인 고정 중계권료와 4년 장기 보장 계약. 리빌딩 구간에서도 현금흐름이 안정적입니다.',
    },
    {
      id: `tv-stream-${team.id}`,
      category: 'tv',
      partnerName: '스트리밍 프라임 + 지상파 하이브리드',
      tierLabel: '승률 인센티브형',
      annualValue: Math.round(28_000_000 * m),
      years: 2,
      winBonusPerWin: 380_000,
      description: '기본료는 낮지만 50승 이상 강팀일수록 막대한 시청률 보너스(승당 +$0.38M)를 지급합니다.',
    },
    {
      id: `tv-global-${team.id}`,
      category: 'tv',
      partnerName: '글로벌 스포츠 미디어 컨소시엄',
      tierLabel: '프리미엄 최고가',
      annualValue: Math.round(42_000_000 * m),
      years: 3,
      winBonusPerWin: 220_000,
      minFanSatisfaction: 78,
      description: '높은 팬 만족도(78%+)를 유지하는 인기 구단에 제안되는 최고가 지역·글로벌 중계권 계약입니다.',
    },
  ];

  const sponsorOffers: BusinessDealOption[] = [
    {
      id: `sp-local-${team.id}`,
      category: 'sponsor',
      partnerName: '지역 금융그룹 저지 패치',
      tierLabel: '안정형 스폰서',
      annualValue: Math.round(14_500_000 * m),
      years: 3,
      winBonusPerWin: 80_000,
      description: '안정적인 연봉 지원과 지역 팬 이벤트 공동 마케팅을 제공하는 표준 저지 패치 스폰서입니다.',
    },
    {
      id: `sp-tech-${team.id}`,
      category: 'sponsor',
      partnerName: '글로벌 AI · 클라우드 테크 파트너',
      tierLabel: '고성장 인센티브',
      annualValue: Math.round(17_500_000 * m),
      years: 2,
      winBonusPerWin: 180_000,
      description: '플레이오프 진출 및 스타 노출도에 따라 보너스가 커지는 프리미엄 테크 스폰서십입니다.',
    },
    {
      id: `sp-luxury-${team.id}`,
      category: 'sponsor',
      partnerName: '글로벌 럭셔리 · 항공 통합 타이틀',
      tierLabel: 'VIP 프리미엄',
      annualValue: Math.round(22_000_000 * m),
      years: 3,
      winBonusPerWin: 140_000,
      minFanSatisfaction: 80,
      description: '팬 만족도 80% 이상 구단만 체결 가능한 최고급 아레나·유니폼 통합 스폰서십입니다.',
    },
  ];

  return { tvOffers, sponsorOffers };
}

export function createInitialBusinessState(team: Team): TeamBusinessState {
  const profile = getTeamMarketProfile(team);
  const { tvOffers, sponsorOffers } = buildBusinessDealOffers(team, profile.multiplier);

  const initialLevel = profile.tier === 'mega' ? 3 : profile.tier === 'large' ? 3 : 2;
  const generalTicketPrice = Math.round(85 * profile.multiplier);
  const vipTicketPrice = Math.round(420 * profile.multiplier);
  const cashReserve =
    profile.tier === 'mega'
      ? 55_000_000
      : profile.tier === 'large'
        ? 42_000_000
        : profile.tier === 'mid'
          ? 32_000_000
          : 26_000_000;

  return {
    teamId: team.id,
    arenaName: profile.arenaName,
    arenaCapacity: profile.capacity,
    marketTier: profile.tier,
    marketLabel: profile.label,
    marketMultiplier: profile.multiplier,
    generalTicketPrice,
    vipTicketPrice,
    arenaLevel: initialLevel,
    trainingFacilityLevel: initialLevel,
    merchFacilityLevel: initialLevel,
    cashReserve,
    seasonTicketRevenueYtd: 0,
    seasonHomeGamesHosted: 0,
    fanSatisfaction: Math.min(94, Math.max(72, Math.round(62 + (team.teamOvr - 74) * 2.1))),
    activeTvDeal: tvOffers[0],
    activeSponsorDeal: sponsorOffers[0],
    availableTvOffers: tvOffers,
    availableSponsorOffers: sponsorOffers,
    upgradeHistory: [],
  };
}

export type FacilityKey = 'arenaLevel' | 'trainingFacilityLevel' | 'merchFacilityLevel';

export const FACILITY_UPGRADE_COSTS: Record<number, number> = {
  1: 8_000_000,
  2: 14_000_000,
  3: 22_000_000,
  4: 34_000_000,
};

export function getFacilityUpgradeCost(currentLevel: number): number | null {
  if (currentLevel >= 5) return null;
  return FACILITY_UPGRADE_COSTS[currentLevel] ?? 20_000_000;
}

export interface BusinessProjection {
  attendancePct: number; // 52..100
  avgAttendance: number;
  vipSeatsSold: number;
  vipSeatsTotal: number;
  fanSatisfactionProjected: number; // 0..100
  ticketRevenuePerHomeGame: number;
  concessionPerHomeGame: number;
  projectedSeasonTicketRevenue: number;
  projectedSeasonConcessionRevenue: number;
  nationalTvShare: number;
  regionalTvRevenue: number;
  sponsorRevenue: number;
  merchRevenue: number;
  topJerseySellers: { name: string; pos: string; ovr: number; sharePct: number }[];
  totalProjectedRevenue: number;
  payrollExpense: number;
  luxuryTaxBill: number;
  /** Phase 25: 최근 4시즌 중 3시즌 이상 사치세 납부(실제 NBA 리피터 세율) 여부 */
  isRepeaterTaxpayer: boolean;
  taxpayerSeasonsLast4: number;
  staffAndArenaOperatingCost: number;
  totalProjectedExpense: number;
  projectedNetProfit: number;
  franchiseValuationB: number;
  ownerGrade: 'A+' | 'A' | 'B+' | 'B' | 'C' | 'D';
  financialHealthScore: number; // 0..100
  monthlyCashFlow: MonthlyCashFlowItem[];
}

export function computeBusinessProjection(
  team: Team,
  business: TeamBusinessState,
  cba: CBAConfig,
  currentSeasonStartYear = 2026
): BusinessProjection {
  const gp = team.wins + team.losses;
  const winPct = gp >= 5 ? team.wins / gp : Math.max(0.28, Math.min(0.74, 0.5 + (team.teamOvr - 80) * 0.032));
  const projectedWins = Math.round(winPct * 82);

  const sortedStars = [...team.players].filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
  const topStarOvr = sortedStars[0]?.ovr ?? 80;
  const starAppealBonus = topStarOvr >= 92 ? 12 : topStarOvr >= 88 ? 8 : topStarOvr >= 84 ? 4 : 0;

  // Fair price baseline scales with marketMultiplier, team quality, and arena level
  const fairGeneral = (74 + (winPct - 0.5) * 35 + starAppealBonus * 0.8 + business.arenaLevel * 5) * business.marketMultiplier;
  const fairVip = (380 + (winPct - 0.5) * 180 + starAppealBonus * 6 + business.arenaLevel * 32) * business.marketMultiplier;

  const genRatio = business.generalTicketPrice / Math.max(30, fairGeneral);
  const vipRatio = business.vipTicketPrice / Math.max(150, fairVip);

  // Demand curve: charging above fair price reduces attendance smoothly
  const genPenalty = genRatio > 1 ? Math.pow(genRatio - 1, 1.35) * 58 : (genRatio - 1) * 18;
  const vipPenalty = vipRatio > 1 ? Math.pow(vipRatio - 1, 1.25) * 48 : (vipRatio - 1) * 14;

  const baseDemand = 82 + (winPct - 0.5) * 28 + starAppealBonus + (business.arenaLevel - 2) * 3.2;
  const attendancePct = Math.max(52, Math.min(100, Number((baseDemand - genPenalty).toFixed(1))));
  const vipOccupancyPct = Math.max(48, Math.min(100, Number((baseDemand + 4 - vipPenalty).toFixed(1))));

  const vipRatioSeats = 0.09 + (business.arenaLevel - 1) * 0.012; // 9%..13.8% VIP/Suite seats
  const vipSeatsTotal = Math.round(business.arenaCapacity * vipRatioSeats);
  const generalSeatsTotal = business.arenaCapacity - vipSeatsTotal;

  const generalSeatsSold = Math.round(generalSeatsTotal * (attendancePct / 100));
  const vipSeatsSold = Math.round(vipSeatsTotal * (vipOccupancyPct / 100));
  const avgAttendance = Math.min(business.arenaCapacity, generalSeatsSold + vipSeatsSold);

  const ticketRevenuePerHomeGame = Math.round(
    generalSeatsSold * business.generalTicketPrice + vipSeatsSold * business.vipTicketPrice
  );
  const concessionSpendPerFan = 24 + business.arenaLevel * 4.5 + business.merchFacilityLevel * 2;
  const concessionPerHomeGame = Math.round(avgAttendance * concessionSpendPerFan);

  const projectedSeasonTicketRevenue = ticketRevenuePerHomeGame * 41;
  const projectedSeasonConcessionRevenue = concessionPerHomeGame * 41;

  // 2026-27 NBA 11-year $76B National Media Rights distribution (~$115M/team)
  const nationalTvShare = 115_000_000;
  const regionalTvRevenue =
    business.activeTvDeal.annualValue + projectedWins * business.activeTvDeal.winBonusPerWin;
  const sponsorRevenue =
    business.activeSponsorDeal.annualValue + projectedWins * business.activeSponsorDeal.winBonusPerWin;

  const merchBase = (11_500_000 + starAppealBonus * 950_000) * business.marketMultiplier;
  const merchRevenue = Math.round(
    merchBase * (0.85 + business.merchFacilityLevel * 0.14) * (0.85 + winPct * 0.35)
  );

  const topJerseySellers = sortedStars.slice(0, 2).map((p, idx) => ({
    name: p.name,
    pos: p.pos,
    ovr: p.ovr,
    sharePct: idx === 0 ? 44 : 26,
  }));

  const totalProjectedRevenue =
    projectedSeasonTicketRevenue +
    projectedSeasonConcessionRevenue +
    nationalTvShare +
    regionalTvRevenue +
    sponsorRevenue +
    merchRevenue;

  // Phase 25: 실제 NBA CBA 리피터 사치세 (최근 4시즌 중 3시즌 이상 사치세 납부 구단)
  const taxpayerSeasonsLast4 = countTaxpayerSeasonsLast4(team, currentSeasonStartYear);
  const isRepeater = isRepeaterTaxpayer(team, currentSeasonStartYear);
  const luxuryTaxBill = computeProgressiveLuxuryTax(team.payroll, cba.luxuryTax, isRepeater);

  // Staff + arena operations & facility maintenance
  const staffSal =
    (team.coach.salary ?? 6_500_000) +
    Object.values(team.staff ?? {}).reduce((s, m) => s + (m?.salary ?? 0), 0);
  const arenaOps =
    (28_000_000 +
      business.arenaLevel * 3_200_000 +
      business.trainingFacilityLevel * 2_400_000 +
      business.merchFacilityLevel * 1_600_000) *
    (0.85 + business.marketMultiplier * 0.15);
  const staffAndArenaOperatingCost = Math.round(staffSal + arenaOps);

  const totalProjectedExpense = team.payroll + luxuryTaxBill + staffAndArenaOperatingCost;
  const projectedNetProfit = totalProjectedRevenue - totalProjectedExpense;

  // Fan satisfaction balances win%, pricing fairness, and arena amenities
  const priceFairnessBonus = genRatio <= 1.0 ? 8 : -Math.round((genRatio - 1) * 32);
  const fanSatisfactionProjected = Math.max(
    35,
    Math.min(
      100,
      Math.round(
        68 +
          (winPct - 0.5) * 30 +
          starAppealBonus * 0.7 +
          (business.arenaLevel - 2) * 3.5 +
          priceFairnessBonus
      )
    )
  );

  // Franchise valuation ($B)
  const profile = getTeamMarketProfile(team);
  const valuationDeltaB =
    (projectedNetProfit / 1_000_000_000) * 6.5 +
    (business.arenaLevel - 2) * 0.18 +
    (business.trainingFacilityLevel - 2) * 0.08 +
    (winPct - 0.5) * 0.7;
  const franchiseValuationB = Number(Math.max(2.6, profile.baseValuationB + valuationDeltaB).toFixed(2));

  // Financial health score (0..100) & Owner profitability grade
  const profitScore = Math.max(0, Math.min(60, 32 + (projectedNetProfit / 1_000_000) * 0.65));
  const attendScore = Math.max(0, Math.min(25, (attendancePct - 55) * 0.55));
  const fanScore = Math.max(0, Math.min(15, fanSatisfactionProjected * 0.15));
  const financialHealthScore = Math.max(15, Math.min(100, Math.round(profitScore + attendScore + fanScore)));

  const ownerGrade: BusinessProjection['ownerGrade'] =
    financialHealthScore >= 90
      ? 'A+'
      : financialHealthScore >= 80
        ? 'A'
        : financialHealthScore >= 70
          ? 'B+'
          : financialHealthScore >= 58
            ? 'B'
            : financialHealthScore >= 45
              ? 'C'
              : 'D';

  // 7-month regular season cash flow breakdown (Oct..Apr)
  const monthNames = ['10월', '11월', '12월', '1월', '2월', '3월', '4월'];
  const monthWeights = [0.09, 0.15, 0.17, 0.18, 0.14, 0.17, 0.10];
  const monthlyCashFlow: MonthlyCashFlowItem[] = monthNames.map((month, idx) => {
    const w = monthWeights[idx];
    const ticketAndConcession = Math.round(
      (projectedSeasonTicketRevenue + projectedSeasonConcessionRevenue) * w
    );
    const tvAndSponsor = Math.round((nationalTvShare + regionalTvRevenue + sponsorRevenue) * w);
    const merch = Math.round(merchRevenue * w);
    const payrollExpense = Math.round(team.payroll * w);
    const luxuryTaxExpense = Math.round(luxuryTaxBill * w);
    const operatingExpense = Math.round(staffAndArenaOperatingCost * w);
    const netProfit =
      ticketAndConcession + tvAndSponsor + merch - (payrollExpense + luxuryTaxExpense + operatingExpense);
    return {
      month,
      ticketAndConcession,
      tvAndSponsor,
      merchRevenue: merch,
      payrollExpense,
      luxuryTaxExpense,
      operatingExpense,
      netProfit,
    };
  });

  return {
    attendancePct,
    avgAttendance,
    vipSeatsSold,
    vipSeatsTotal,
    fanSatisfactionProjected,
    ticketRevenuePerHomeGame,
    concessionPerHomeGame,
    projectedSeasonTicketRevenue,
    projectedSeasonConcessionRevenue,
    nationalTvShare,
    regionalTvRevenue,
    sponsorRevenue,
    merchRevenue,
    topJerseySellers,
    totalProjectedRevenue,
    payrollExpense: team.payroll,
    luxuryTaxBill,
    isRepeaterTaxpayer: isRepeater,
    taxpayerSeasonsLast4,
    staffAndArenaOperatingCost,
    totalProjectedExpense,
    projectedNetProfit,
    franchiseValuationB,
    ownerGrade,
    financialHealthScore,
    monthlyCashFlow,
  };
}

/**
 * Computes revenue-maximizing ticket prices while preserving healthy fan satisfaction (>= 80).
 */
export function computeOptimalTicketPrices(
  team: Team,
  business: TeamBusinessState,
  cba: CBAConfig
): { generalTicketPrice: number; vipTicketPrice: number } {
  let bestGen = business.generalTicketPrice;
  let bestVip = business.vipTicketPrice;
  let bestScore = -Infinity;

  for (let g = 55; g <= 210; g += 5) {
    for (let v = 280; v <= 1100; v += 25) {
      const proj = computeBusinessProjection(
        team,
        { ...business, generalTicketPrice: g, vipTicketPrice: v },
        cba
      );
      if (proj.fanSatisfactionProjected < 78) continue;
      const score =
        proj.ticketRevenuePerHomeGame +
        proj.concessionPerHomeGame +
        proj.fanSatisfactionProjected * 8_000;
      if (score > bestScore) {
        bestScore = score;
        bestGen = g;
        bestVip = v;
      }
    }
  }

  return { generalTicketPrice: bestGen, vipTicketPrice: bestVip };
}

export function applyFacilityUpgrade(
  business: TeamBusinessState,
  facility: FacilityKey,
  currentDate: string
): { business: TeamBusinessState; upgraded: boolean; cost: number; label: string; reason?: string } {
  const currentLevel = business[facility];
  const cost = getFacilityUpgradeCost(currentLevel);
  if (cost === null) {
    return { business, upgraded: false, cost: 0, label: '', reason: '이미 최고 레벨(Lv.5)입니다.' };
  }
  if (business.cashReserve < cost) {
    return {
      business,
      upgraded: false,
      cost,
      label: '',
      reason: `구단 운영 현금이 부족합니다. (필요: $${(cost / 1_000_000).toFixed(1)}M / 보유: $${(business.cashReserve / 1_000_000).toFixed(1)}M)`,
    };
  }

  const nextLevel = currentLevel + 1;
  const labelMap: Record<FacilityKey, string> = {
    arenaLevel: `아레나 시설 Lv.${nextLevel} 업그레이드 (스위트룸·LED 전광판)`,
    trainingFacilityLevel: `트레이닝·메디컬 센터 Lv.${nextLevel} 업그레이드`,
    merchFacilityLevel: `팬존·유니폼 굿즈 스토어 Lv.${nextLevel} 확장`,
  };
  const label = labelMap[facility];

  return {
    business: {
      ...business,
      [facility]: nextLevel,
      cashReserve: business.cashReserve - cost,
      fanSatisfaction: Math.min(100, business.fanSatisfaction + 3),
      upgradeHistory: [
        { date: currentDate, label, cost },
        ...business.upgradeHistory,
      ].slice(0, 20),
    },
    upgraded: true,
    cost,
    label,
  };
}

export function signBusinessDeal(
  business: TeamBusinessState,
  dealId: string
): { business: TeamBusinessState; signed: boolean; deal?: BusinessDealOption; reason?: string } {
  const all = [...business.availableTvOffers, ...business.availableSponsorOffers];
  const target = all.find((d) => d.id === dealId);
  if (!target) {
    return { business, signed: false, reason: '유효하지 않은 계약 제안입니다.' };
  }
  if (target.minFanSatisfaction && business.fanSatisfaction < target.minFanSatisfaction) {
    return {
      business,
      signed: false,
      reason: `팬 만족도 ${target.minFanSatisfaction}% 이상 달성 시 체결 가능합니다. (현재 ${business.fanSatisfaction}%)`,
    };
  }

  const next: TeamBusinessState =
    target.category === 'tv'
      ? { ...business, activeTvDeal: target }
      : { ...business, activeSponsorDeal: target };

  return { business: next, signed: true, deal: target };
}

/**
 * Records live home-game ticket & concession revenue into cashReserve during simulation.
 */
export function recordHomeGameBusinessRevenue(
  team: Team,
  business: TeamBusinessState,
  cba: CBAConfig,
  homeWon: boolean
): TeamBusinessState {
  const proj = computeBusinessProjection(team, business, cba);
  const gameGross = proj.ticketRevenuePerHomeGame + proj.concessionPerHomeGame;
  const perGameNetCash = Math.round(proj.projectedNetProfit / 41);
  const nextFan = Math.max(
    35,
    Math.min(100, Math.round(business.fanSatisfaction + (homeWon ? 1.2 : -0.8)))
  );

  return {
    ...business,
    seasonTicketRevenueYtd: business.seasonTicketRevenueYtd + gameGross,
    seasonHomeGamesHosted: business.seasonHomeGamesHosted + 1,
    cashReserve: Math.max(0, business.cashReserve + Math.max(-2_500_000, perGameNetCash)),
    fanSatisfaction: nextFan,
  };
}

export interface FacilitySynergyBonuses {
  trainingLevel: number;
  arenaLevel: number;
  merchLevel: number;
  /** Multiplier for individual focused training speed (0.92x .. 1.24x) */
  trainingSpeedMult: number;
  trainingSpeedPctLabel: string;
  /** Extra medical fatigue/injury reduction points (-4 .. +12) */
  medicalProtectionBonus: number;
  /** Extra chance (0..0.25) for injured players to recover 1 extra game faster per matchday */
  extraRecoveryChance: number;
  /** FA signing interest bonus (-2.7 .. +8.1) */
  faAppealBonus: number;
  /** Offseason youth growth OVR bonus (+1 at Lv.4+) */
  offseasonYouthBonus: number;
}

/**
 * Phase 12C: Translates Arena & Training/Medical Complex levels into real gameplay synergies
 * across Player Development (§56), Medical/Fatigue (§54), Free Agency (§43), and Offseason Growth (§55).
 */
export function computeFacilityBonuses(business?: TeamBusinessState | null): FacilitySynergyBonuses {
  const trainingLevel = business?.trainingFacilityLevel ?? 2;
  const arenaLevel = business?.arenaLevel ?? 2;
  const merchLevel = business?.merchFacilityLevel ?? 2;

  const trainingSpeedMult = Number((1 + (trainingLevel - 2) * 0.08).toFixed(2));
  const speedPct = Math.round((trainingSpeedMult - 1) * 100);
  const trainingSpeedPctLabel = speedPct >= 0 ? `+${speedPct}%` : `${speedPct}%`;
  const medicalProtectionBonus = (trainingLevel - 2) * 4; // Lv.1: -4%, Lv.2: 0%, Lv.3: +4%, Lv.4: +8%, Lv.5: +12%
  const extraRecoveryChance = trainingLevel >= 5 ? 0.25 : trainingLevel === 4 ? 0.14 : trainingLevel === 3 ? 0.06 : 0;
  const faAppealBonus = Number(((arenaLevel - 2) * 1.5 + (trainingLevel - 2) * 1.2).toFixed(1));
  const offseasonYouthBonus = trainingLevel >= 4 ? 1 : 0;

  return {
    trainingLevel,
    arenaLevel,
    merchLevel,
    trainingSpeedMult,
    trainingSpeedPctLabel,
    medicalProtectionBonus,
    extraRecoveryChance,
    faAppealBonus,
    offseasonYouthBonus,
  };
}

