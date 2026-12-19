import type {
  CBAConfig,
  ContractYearEntry,
  DraftProspect,
  OffseasonState,
  Player,
  RookieScaleContractOffer,
  StashedProspectRight,
  SummerLeaguePlayerStat,
  SummerLeagueRookieReport,
  SummerLeagueState,
  SummerLeagueTeamStanding,
  Team,
} from '../../types/game';
import { computeTeamOvr } from '../../utils/format';
import { ensurePlayer2KProfile } from '../match/badgeEngine';
import { getRookieScaleSalary, getSecondRoundSalary, prospectToPlayer } from './offseasonEngine';
import { detectProspectRegion, formatCeilingEstimate } from './scoutingEngine';
import { assignJerseyNumberForTeam } from '../cba/jerseyNumberEngine';
import { createInitialLeagueRecordsState } from '../analytics/recordsEngine';

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function hashFloat(seed: string): number {
  return (hashStr(seed) % 10000) / 10000;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export interface RookieScaleTermsResult {
  pickNumber: number;
  scalePct: number;
  scale100Salary: number;
  capHold120: number;
  year1Salary: number;
  year2Salary: number;
  year3ToSalary: number;
  year4ToSalary: number;
  totalFourYearValue: number;
  capSavingsVs120: number;
  contractLabel: string;
  contractYears: ContractYearEntry[];
  moraleDelta: number;
  gmLoyaltyDelta: number;
  agentTone: 'delighted' | 'accepted' | 'reluctant' | 'hostile';
  agentComment: string;
}

/**
 * 2023~26 CBA 1라운드 루키 스케일 계약 조건 산출 (80% ~ 120% 스케일 · 2+2 팀 옵션 구조)
 */
export function computeRookieScaleTerms(
  pickNumber: number,
  scalePctRaw: number,
  draftYear: number,
  capGrowthMult = 1
): RookieScaleTermsResult {
  const clampedPick = clamp(Math.round(pickNumber), 1, 30);
  const scalePct = clamp(Math.round(scalePctRaw), 80, 120);
  const capHold120 = getRookieScaleSalary(clampedPick, capGrowthMult);
  const scale100Salary = Math.round(capHold120 / 1.2);

  const year1Salary = Math.round(scale100Salary * (scalePct / 100));
  const year2Salary = Math.round(year1Salary * 1.05);
  const year3ToSalary = Math.round(year2Salary * 1.05);
  const yr4Bump = clampedPick <= 5 ? 1.26 : clampedPick <= 14 ? 1.32 : 1.44;
  const year4ToSalary = Math.round(year3ToSalary * yr4Bump);
  const totalFourYearValue = year1Salary + year2Salary + year3ToSalary + year4ToSalary;
  const capSavingsVs120 = Math.max(0, capHold120 - year1Salary);

  const mkLabel = (sy: number) => `${sy}-${String((sy + 1) % 100).padStart(2, '0')}`;
  const contractYears: ContractYearEntry[] = [
    { seasonStartYear: draftYear, seasonLabel: mkLabel(draftYear), salary: year1Salary, status: 'guaranteed' },
    { seasonStartYear: draftYear + 1, seasonLabel: mkLabel(draftYear + 1), salary: year2Salary, status: 'guaranteed' },
    {
      seasonStartYear: draftYear + 2,
      seasonLabel: mkLabel(draftYear + 2),
      salary: year3ToSalary,
      status: 'TO',
      optionDecision: 'pending',
    },
    {
      seasonStartYear: draftYear + 3,
      seasonLabel: mkLabel(draftYear + 3),
      salary: year4ToSalary,
      status: 'TO',
      optionDecision: 'pending',
    },
  ];

  let moraleDelta = 0;
  let gmLoyaltyDelta = 0;
  let agentTone: RookieScaleTermsResult['agentTone'] = 'accepted';
  let agentComment = '';

  if (scalePct >= 120) {
    moraleDelta = 6;
    gmLoyaltyDelta = 2;
    agentTone = 'delighted';
    agentComment = '에이전트: "NBA 표준 관례인 120% 풀 스케일을 존중해 주셔서 감사합니다! 구단과의 신뢰를 바탕으로 즉시 서명하겠습니다."';
  } else if (scalePct >= 105) {
    moraleDelta = 1;
    gmLoyaltyDelta = 0;
    agentTone = 'accepted';
    agentComment = `에이전트: "관례(120%)보다는 소폭 낮지만(${scalePct}%) 수용 가능한 조건입니다. 2+2 팀 옵션 구조로 서명하겠습니다."`;
  } else if (scalePct >= 95) {
    moraleDelta = -4;
    gmLoyaltyDelta = -2;
    agentTone = 'reluctant';
    agentComment = `에이전트: "${scalePct}% 스케일은 타 구단 1R 대우에 비해 아쉽습니다. 루키 스케일 규정상 서명하지만 초기 사기가 다소 하락합니다."`;
  } else {
    moraleDelta = -11;
    gmLoyaltyDelta = -5;
    agentTone = 'hostile';
    agentComment = `에이전트: "${scalePct}% 저가 압박은 리그 관례에 크게 어긋납니다! CBA 하한(80%) 규정 때문에 강제 서명은 하지만 에이전트 관계와 선수 사기에 큰 타격이 남습니다."`;
  }

  const endYr = String((draftYear + 4) % 100).padStart(2, '0');
  const contractLabel = `4yr/RS-${scalePct}% (${draftYear}-${endYr}) 2+2 TO`;

  return {
    pickNumber: clampedPick,
    scalePct,
    scale100Salary,
    capHold120,
    year1Salary,
    year2Salary,
    year3ToSalary,
    year4ToSalary,
    totalFourYearValue,
    capSavingsVs120,
    contractLabel,
    contractYears,
    moraleDelta,
    gmLoyaltyDelta,
    agentTone,
    agentComment,
  };
}

export function buildPendingRookieScaleOffer(params: {
  player: Player;
  pickNumber: number;
  draftYear: number;
  capGrowthMult?: number;
}): RookieScaleContractOffer {
  const terms = computeRookieScaleTerms(params.pickNumber, 120, params.draftYear, params.capGrowthMult ?? 1);
  return {
    playerId: params.player.id,
    playerName: params.player.name,
    pos: params.player.pos,
    pickNumber: params.pickNumber,
    draftYear: params.draftYear,
    scale100Salary: terms.scale100Salary,
    scalePct: 120,
    firstYearSalary: terms.year1Salary,
    totalFourYearValue: terms.totalFourYearValue,
    status: 'pending',
    agentNote: '미서명 (현재 120% 캡 홀드 적용 중 · 80~120% 협상 가능)',
  };
}

/**
 * 유저 구단의 1라운드 지명 신인에게 80~120% 루키 스케일(2+2 TO) 계약을 최종 적용한다.
 */
export function applyRookieScaleContractSigning(params: {
  team: Team;
  deal: RookieScaleContractOffer;
  scalePct: number;
  cba: CBAConfig;
  currentDate: string;
}): {
  team: Team;
  updatedDeal: RookieScaleContractOffer;
  terms: RookieScaleTermsResult;
  error?: string;
} {
  const nextTeam = structuredClone(params.team);
  const pl = nextTeam.players.find((p) => p.id === params.deal.playerId);
  if (!pl) {
    return {
      team: params.team,
      updatedDeal: params.deal,
      terms: computeRookieScaleTerms(params.deal.pickNumber, params.scalePct, params.deal.draftYear),
      error: '로스터에서 해당 1라운드 지명 신인을 찾을 수 없습니다.',
    };
  }

  const growthMult = params.cba.salaryCap / 164_961_000;
  const terms = computeRookieScaleTerms(params.deal.pickNumber, params.scalePct, params.deal.draftYear, growthMult);

  pl.salary = terms.year1Salary;
  pl.contract = terms.contractLabel;
  pl.contractYears = terms.contractYears;
  pl.isExpiring = false;
  pl.morale = clamp((pl.morale ?? 78) + terms.moraleDelta, 30, 99);
  pl.contractHistory = [
    {
      season: `${params.deal.draftYear}-${String((params.deal.draftYear + 1) % 100).padStart(2, '0')}`,
      date: params.currentDate,
      teamAbbr: nextTeam.abbr,
      type: 'draft',
      summary: `1R #${params.deal.pickNumber} 루키 스케일 ${terms.scalePct}% 확정 (${terms.contractLabel})`,
      annualSalary: terms.year1Salary,
    },
    ...(pl.contractHistory ?? []).slice(0, 8),
  ];

  nextTeam.payroll = nextTeam.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0) + nextTeam.deadCap;
  nextTeam.teamOvr = computeTeamOvr(nextTeam.players);

  const updatedDeal: RookieScaleContractOffer = {
    ...params.deal,
    scalePct: terms.scalePct,
    firstYearSalary: terms.year1Salary,
    totalFourYearValue: terms.totalFourYearValue,
    status: 'signed',
    agentNote: `${terms.scalePct}% 루키 스케일 서명 완료 (${terms.contractLabel})`,
  };

  return { team: nextTeam, updatedDeal, terms };
}

export function inferOverseasLeague(origin: string, prospectId: string): string {
  const lower = origin.toLowerCase();
  if (lower.includes('spain') || lower.includes('스페인') || lower.includes('real madrid') || lower.includes('barcelona')) {
    return 'Liga ACB / EuroLeague (스페인)';
  }
  if (lower.includes('france') || lower.includes('프랑스') || lower.includes('nanterre') || lower.includes('bourg')) {
    return 'LNB Pro A / EuroLeague (프랑스)';
  }
  if (lower.includes('australia') || lower.includes('호주') || lower.includes('nbl')) {
    return 'NBL Next Stars (호주)';
  }
  if (lower.includes('serbia') || lower.includes('세르비아') || lower.includes('partizan') || lower.includes('crvena')) {
    return 'ABA League / EuroLeague (세르비아)';
  }
  if (lower.includes('germany') || lower.includes('독일') || lower.includes('bayern')) {
    return 'BBL / EuroLeague (독일)';
  }
  const defaults = [
    'EuroLeague (유럽 최상위 프로)',
    'Liga ACB (스페인 프로리그)',
    'LNB Pro A (프랑스 프로리그)',
    'NBL Next Stars (호주 프로리그)',
  ];
  return defaults[hashStr(prospectId) % defaults.length];
}

export function isInternationalProspect(prospect: Pick<DraftProspect, 'origin'>): boolean {
  return detectProspectRegion(prospect.origin) === 'international';
}

/**
 * 해외 유망주를 NBA 로스터·캡에서 제외하고 드래프트-앤-스태시(Draft-and-Stash) 권리로 보관한다.
 */
export function createStashedRightFromProspect(params: {
  prospect: DraftProspect;
  teamAbbr: string;
  pickNumber: number;
  round: 1 | 2;
  draftYear: number;
}): StashedProspectRight {
  const player = prospectToPlayer(
    params.prospect,
    params.teamAbbr,
    params.pickNumber,
    params.draftYear,
    0,
    'draft_and_stash'
  );
  player.contract = `Draft & Stash (${params.draftYear} #${params.pickNumber})`;
  const overseasLeague = inferOverseasLeague(params.prospect.origin, params.prospect.id);
  const buyoutCost = 650_000 + (hashStr(params.prospect.id) % 5) * 50_000; // $650K ~ $850K (CBA excl. range)

  return {
    id: `stash-${params.draftYear}-${params.pickNumber}-${params.prospect.id.slice(-8)}`,
    player,
    draftYear: params.draftYear,
    pickNumber: params.pickNumber,
    round: params.round,
    overseasLeague,
    buyoutCost,
    seasonsStashed: 0,
    initialOvr: player.ovr,
    overseasNote: `${overseasLeague} 임대 육성 중 · 샐러리캡 $0 · 로스터 슬롯 미점유`,
  };
}

/**
 * 이미 로스터에 합류한 당해 드래프트 루키(해외/2R 등)를 정규시즌 개막 전 해외 스태시 권리로 전환한다.
 */
export function stashRosteredRookie(params: {
  team: Team;
  playerId: string;
  draftYear: number;
  pickNumber: number;
  round: 1 | 2;
  originHint?: string;
}): { team: Team; right?: StashedProspectRight; error?: string } {
  const nextTeam = structuredClone(params.team);
  const idx = nextTeam.players.findIndex((p) => p.id === params.playerId);
  if (idx < 0) return { team: params.team, error: '해당 신인을 로스터에서 찾을 수 없습니다.' };

  const pl = nextTeam.players[idx];
  nextTeam.players.splice(idx, 1);
  if (nextTeam.starterIds) {
    nextTeam.starterIds = nextTeam.starterIds.filter((id) => id !== pl.id);
  }

  const overseasLeague = inferOverseasLeague(params.originHint ?? 'Europe / Overseas', pl.id);
  const buyoutCost = 675_000 + (hashStr(pl.id) % 4) * 50_000;
  const stashedPlayer: Player = {
    ...pl,
    salary: 0,
    isTwoWay: false,
    contract: `Draft & Stash (${params.draftYear} #${params.pickNumber})`,
    contractYears: undefined,
  };

  const right: StashedProspectRight = {
    id: `stash-${params.draftYear}-${params.pickNumber}-${pl.id.slice(-8)}`,
    player: stashedPlayer,
    draftYear: params.draftYear,
    pickNumber: params.pickNumber,
    round: params.round,
    overseasLeague,
    buyoutCost,
    seasonsStashed: 0,
    initialOvr: pl.ovr,
    overseasNote: `${overseasLeague} 파견 계약 · 캡 히트 $0 · 언제든 NBA 콜업 가능`,
  };

  nextTeam.stashedRights = [...(nextTeam.stashedRights ?? []), right];
  nextTeam.payroll = nextTeam.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0) + nextTeam.deadCap;
  nextTeam.teamOvr = computeTeamOvr(nextTeam.players);

  return { team: nextTeam, right };
}

/**
 * 시즌 롤오버 시 해외 스태시 유망주들의 해외 리그 실전 성장을 결정론적으로 반영한다.
 * (Math.random() 미사용 -> 다년 시뮬레이션 PRNG 스트림 보존)
 */
export function advanceStashedRightsOnRollover(
  rights: StashedProspectRight[] | undefined,
  nextSeasonStartYear: number
): StashedProspectRight[] {
  if (!rights || rights.length === 0) return [];
  return rights
    .map((right) => {
      const nextSeasons = right.seasonsStashed + 1;
      const pl = structuredClone(right.player);
      pl.age += 1;
      const ceiling = pl.hiddenProfile?.potential ?? Math.min(90, pl.ovr + 10);
      const roll = hashFloat(`stash-grow-${right.id}-${nextSeasonStartYear}`);
      let gain = 0;
      if (pl.age <= 24 && pl.ovr < ceiling) {
        gain = roll > 0.62 ? 3 : roll > 0.24 ? 2 : 1;
        gain = Math.min(gain, Math.max(0, ceiling - pl.ovr));
      } else if (pl.age <= 26 && pl.ovr < ceiling) {
        gain = roll > 0.55 ? 1 : 0;
      }

      if (gain > 0) {
        pl.ovr = clamp(pl.ovr + gain, 60, 96);
        pl.ratings = {
          off: clamp(pl.ratings.off + gain, 50, 98),
          def: clamp(pl.ratings.def + Math.max(0, gain - (roll > 0.5 ? 0 : 1)), 50, 98),
          sht: clamp(pl.ratings.sht + gain, 50, 98),
          ply: clamp(pl.ratings.ply + Math.max(0, gain - 1), 50, 98),
          ath: clamp(pl.ratings.ath + (pl.age <= 22 ? 1 : 0), 50, 98),
          iq: clamp(pl.ratings.iq + gain + 1, 50, 98),
        };
        const rehydrated = ensurePlayer2KProfile(pl);
        pl.subRatings = rehydrated.subRatings;
        pl.badges = rehydrated.badges;
      }

      const totalGain = pl.ovr - right.initialOvr;
      return {
        ...right,
        player: pl,
        seasonsStashed: nextSeasons,
        overseasNote: `${right.overseasLeague} ${nextSeasons}시즌차 (지명 대비 OVR ${totalGain >= 0 ? `+${totalGain}` : totalGain}) · NBA 콜업 준비 완료`,
      };
    })
    .filter((r) => r.seasonsStashed <= 5 && r.player.age <= 29);
}

/**
 * 해외 스태시 권리 보유 유망주를 NBA 정식 로스터로 콜업·계약한다.
 */
export function callUpStashedRight(params: {
  team: Team;
  stashId: string;
  cba: CBAConfig;
  seasonStartYear: number;
  currentDate: string;
}): { team: Team; calledUpPlayer?: Player; error?: string } {
  const nextTeam = structuredClone(params.team);
  const rights = nextTeam.stashedRights ?? [];
  const rightIdx = rights.findIndex((r) => r.id === params.stashId);
  if (rightIdx < 0) return { team: params.team, error: '해당 해외 스태시 권리를 찾을 수 없습니다.' };

  const stdCount = nextTeam.players.filter((p) => !p.isTwoWay).length;
  if (stdCount >= 15) {
    return {
      team: params.team,
      error: '표준 로스터가 15명 만원입니다. 먼저 선수 1명을 웨이브하거나 트레이드해 자리를 비워주세요.',
    };
  }

  const right = rights[rightIdx];
  const growthMult = params.cba.salaryCap / 164_961_000;
  let salary = getSecondRoundSalary(Math.max(31, right.pickNumber), params.cba);
  let contractLabel = `3yr/2R-Exc (${params.seasonStartYear}-${String((params.seasonStartYear + 3) % 100).padStart(2, '0')}) TO`;
  let contractYears: ContractYearEntry[] | undefined;

  if (right.round === 1) {
    const terms = computeRookieScaleTerms(right.pickNumber, 120, params.seasonStartYear, growthMult);
    salary = terms.year1Salary;
    contractLabel = terms.contractLabel;
    contractYears = terms.contractYears;
  }

  const calledUp: Player = {
    ...structuredClone(right.player),
    salary,
    contract: contractLabel,
    contractYears,
    isTwoWay: false,
    isExpiring: false,
    yos: 0,
    fatigue: 0,
    morale: 84,
    contractHistory: [
      {
        season: `${params.seasonStartYear}-${String((params.seasonStartYear + 1) % 100).padStart(2, '0')}`,
        date: params.currentDate,
        teamAbbr: nextTeam.abbr,
        type: 'draft',
        summary: `해외 스태시 NBA 콜업 (${right.overseasLeague} · 바이아웃 $${(right.buyoutCost / 1000).toFixed(0)}K)`,
        annualSalary: salary,
      },
      ...(right.player.contractHistory ?? []).slice(0, 6),
    ],
  };

  const jerseyRes = assignJerseyNumberForTeam({
    player: calledUp,
    teamId: nextTeam.id,
    existingRoster: nextTeam.players,
    leagueRecords: createInitialLeagueRecordsState(),
  });
  calledUp.jerseyNumber = jerseyRes.jerseyNumber;

  nextTeam.stashedRights = rights.filter((r) => r.id !== params.stashId);
  nextTeam.players.push(calledUp);
  nextTeam.payroll = nextTeam.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0) + nextTeam.deadCap;
  nextTeam.teamOvr = computeTeamOvr(nextTeam.players);

  return { team: nextTeam, calledUpPlayer: calledUp };
}

/**
 * 라스베이거스 서머리그(5경기 미니 토너먼트) 결정론적 시뮬레이션.
 * 드래프트 신인 및 23세 이하 영건 중심 30구단 리그를 치르고 MVP·리더·유저 신인 스카우팅 검증 리포트를 산출한다.
 * (숨김 POT/HD 수치는 절대 노출하지 않음)
 */
export function simulateLasVegasSummerLeague(params: {
  teams: Team[];
  offseason: OffseasonState;
  userTeamId: string | null;
}): SummerLeagueState {
  const { teams, offseason, userTeamId } = params;
  const draftYear = offseason.draftYear;

  const pickByPlayerNameAndTeam = new Map<string, number>();
  for (const sel of offseason.selections) {
    pickByPlayerNameAndTeam.set(`${sel.teamId}:${sel.prospect.name}`, sel.pickNumber);
  }

  // Pick 5 Summer League core players per team (newly drafted rookies + youngest prospects/2-ways)
  const rosterStrengthByTeam = new Map<string, number>();
  const slPlayers: SummerLeaguePlayerStat[] = [];
  const teamStandingMap = new Map<string, SummerLeagueTeamStanding>();

  for (const t of teams) {
    const rookies = t.players.filter(
      (p) => p.rookieMeta?.draftYear === draftYear || pickByPlayerNameAndTeam.has(`${t.id}:${p.name}`)
    );
    const others = t.players
      .filter((p) => !rookies.some((r) => r.id === p.id))
      .sort((a, b) => a.age - b.age || Number(b.isTwoWay) - Number(a.isTwoWay) || b.ovr - a.ovr);
    const slCore = [...rookies, ...others].slice(0, 5);
    const avgOvr = slCore.length > 0 ? slCore.reduce((s, p) => s + p.ovr, 0) / slCore.length : 70;
    rosterStrengthByTeam.set(t.id, avgOvr);

    teamStandingMap.set(t.id, {
      teamId: t.id,
      teamAbbr: t.abbr,
      teamName: t.name,
      wins: 0,
      losses: 0,
      pointDiff: 0,
    });

    for (let idx = 0; idx < slCore.length; idx++) {
      const p = slCore[idx];
      const pickNum = pickByPlayerNameAndTeam.get(`${t.id}:${p.name}`) ?? p.rookieMeta?.draftPick;
      const seedBase = `sl-${draftYear}-${t.id}-${p.id}`;
      const formVar = (hashFloat(`${seedBase}-form`) - 0.48) * 9.5; // realistic hot/cold summer variance
      const usageBoost = idx === 0 ? 3.8 : idx === 1 ? 2.1 : idx === 2 ? 0.6 : -1.5;
      const gp = 5;

      const ppg = round1(clamp(6.2 + (p.ratings.off - 64) * 0.42 + usageBoost + formVar * 0.65, 4.2, 28.8));
      const isBig = p.pos.includes('C') || p.pos.includes('PF');
      const isGuard = p.pos.includes('PG') || p.pos.includes('SG');
      const rpg = round1(
        clamp(
          (isBig ? 6.4 : 3.2) + (p.ratings.ath - 70) * 0.14 + (hashFloat(`${seedBase}-reb`) - 0.5) * 3.2,
          1.4,
          12.8
        )
      );
      const apg = round1(
        clamp(
          (isGuard ? 4.2 : 1.7) + (p.ratings.ply - 68) * 0.17 + (hashFloat(`${seedBase}-ast`) - 0.5) * 2.4,
          0.6,
          9.4
        )
      );
      const spg = round1(clamp(0.6 + (p.ratings.def - 68) * 0.045 + hashFloat(`${seedBase}-stl`) * 0.9, 0.2, 2.8));
      const bpg = round1(
        clamp((isBig ? 1.1 : 0.25) + (p.ratings.def - 68) * 0.04 + hashFloat(`${seedBase}-blk`) * 0.8, 0.1, 3.1)
      );
      const fgPct = round1(
        clamp(39.5 + (p.ratings.off - 68) * 0.35 + formVar * 1.15, 31.2, 61.5)
      );
      const tpPct = round1(
        clamp(30.5 + (p.ratings.sht - 68) * 0.42 + (hashFloat(`${seedBase}-3p`) - 0.5) * 12, 18.0, 52.0)
      );

      const slScore = round1(ppg + rpg * 0.85 + apg * 1.15 + spg * 1.8 + bpg * 1.6 + (fgPct - 43) * 0.35);

      const expectedScore = pickNum && pickNum <= 5 ? 27 : pickNum && pickNum <= 14 ? 23 : pickNum && pickNum <= 30 ? 18.5 : 15.5;
      const stockTag: SummerLeaguePlayerStat['stockTag'] =
        slScore >= expectedScore + 3.2 && fgPct >= 43
          ? 'riser'
          : slScore <= expectedScore - 3.6 || fgPct < 36.5
            ? 'faller'
            : 'steady';

      slPlayers.push({
        playerId: p.id,
        name: p.name,
        pos: p.pos,
        teamId: t.id,
        teamAbbr: t.abbr,
        pickNumber: pickNum,
        gp,
        ppg,
        rpg,
        apg,
        spg,
        bpg,
        fgPct,
        tpPct,
        slScore,
        stockTag,
      });
    }
  }

  // Simulate 5-game Las Vegas Summer League schedule deterministically
  const teamIds = teams.map((t) => t.id);
  const n = teamIds.length;
  for (let round = 0; round < 5; round++) {
    const paired = new Set<string>();
    for (let i = 0; i < n; i++) {
      const aId = teamIds[i];
      if (paired.has(aId)) continue;
      const offset = ((round * 7 + 1) % Math.max(1, n - 1)) + 1;
      let bIdx = (i + offset) % n;
      while (paired.has(teamIds[bIdx]) || bIdx === i) {
        bIdx = (bIdx + 1) % n;
        if (paired.size >= n - 1) break;
      }
      const bId = teamIds[bIdx];
      if (aId === bId || paired.has(bId)) continue;
      paired.add(aId);
      paired.add(bId);

      const strA = rosterStrengthByTeam.get(aId) ?? 70;
      const strB = rosterStrengthByTeam.get(bId) ?? 70;
      const swing = (hashFloat(`sl-game-${draftYear}-r${round}-${aId}-${bId}`) - 0.5) * 24;
      const diff = Math.round((strA - strB) * 1.15 + swing);
      const finalDiff = diff === 0 ? (hashStr(`${aId}-${round}`) % 2 === 0 ? 2 : -2) : diff;

      const stA = teamStandingMap.get(aId)!;
      const stB = teamStandingMap.get(bId)!;
      if (finalDiff > 0) {
        stA.wins += 1;
        stA.pointDiff += finalDiff;
        stB.losses += 1;
        stB.pointDiff -= finalDiff;
      } else {
        stB.wins += 1;
        stB.pointDiff += Math.abs(finalDiff);
        stA.losses += 1;
        stA.pointDiff -= Math.abs(finalDiff);
      }
    }
  }

  const standings = [...teamStandingMap.values()].sort(
    (a, b) => b.wins - a.wins || b.pointDiff - a.pointDiff || a.teamAbbr.localeCompare(b.teamAbbr)
  );
  if (standings[0]) {
    standings[0].isChampion = true;
  }
  const champion = standings[0] ?? {
    teamId: teams[0]?.id ?? 'OKC',
    teamAbbr: teams[0]?.abbr ?? 'OKC',
  };

  const playerLeaders = [...slPlayers].sort((a, b) => b.slScore - a.slScore || b.ppg - a.ppg);
  const topTeamSet = new Set(standings.slice(0, 8).map((s) => s.teamId));
  const mvp =
    playerLeaders.find((p) => topTeamSet.has(p.teamId) && p.pickNumber !== undefined) ??
    playerLeaders.find((p) => topTeamSet.has(p.teamId)) ??
    playerLeaders[0];

  // Build qualitative Summer League scouting reports for USER's drafted rookies (no raw POT exposed!)
  const userTeam = userTeamId ? teams.find((t) => t.id === userTeamId) ?? null : null;
  const userRookieReports: SummerLeagueRookieReport[] = [];
  if (userTeam) {
    const userSlRookies = slPlayers.filter(
      (s) => s.teamId === userTeam.id && s.pickNumber !== undefined
    );
    for (const st of userSlRookies) {
      const pl = userTeam.players.find((p) => p.id === st.playerId);
      const trueCeil = pl?.rookieMeta?.trueCeiling ?? pl?.hiddenProfile?.potential ?? 80;
      const ceilingRefinement = formatCeilingEstimate(trueCeil, st.stockTag === 'riser');
      const scoutingVerdict =
        st.stockTag === 'riser'
          ? `🔥 서머리그 주가 급등! 평균 ${st.ppg}득점(FG ${st.fgPct}%)으로 NBA 스피드 적응을 증명했습니다. 개막전 로테이션 즉시 투입이 유력합니다.`
          : st.stockTag === 'faller'
            ? `⚠️ 서머리그 야투 효율(${st.fgPct}%)과 피지컬 대응에서 과제가 노출됐습니다. G-리그 병행 및 슛 선택 교정이 권장됩니다.`
            : `✅ 예상 범위에 부합하는 안정적 데뷔 무대(${st.ppg}득점 · ${st.rpg}리바 · ${st.apg}어시). 트레이닝 캠프 경쟁 준비가 순조롭습니다.`;

      userRookieReports.push({
        playerId: st.playerId,
        name: st.name,
        pos: st.pos,
        pickNumber: st.pickNumber ?? 60,
        ppg: st.ppg,
        rpg: st.rpg,
        apg: st.apg,
        fgPct: st.fgPct,
        stockTag: st.stockTag,
        scoutingVerdict,
        ceilingRefinement,
      });
    }
  }

  return {
    draftYear,
    completed: true,
    championTeamId: champion.teamId,
    championTeamAbbr: champion.teamAbbr,
    mvpPlayerId: mvp?.playerId ?? '',
    mvpName: mvp?.name ?? '—',
    mvpTeamId: mvp?.teamAbbr ?? champion.teamAbbr,
    mvpStatLine: mvp ? `${mvp.ppg} PPG · ${mvp.rpg} RPG · ${mvp.apg} APG (FG ${mvp.fgPct}%)` : '',
    standings,
    playerLeaders: playerLeaders.slice(0, 24),
    userRookieReports,
  };
}
