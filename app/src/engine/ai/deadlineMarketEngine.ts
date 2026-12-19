import type {
  ActivityLog,
  BuyoutCandidate,
  CBAConfig,
  DeadlineMarketState,
  DeadlineRumorItem,
  FreeAgent,
  InboxMessage,
  Player,
  Team,
  WaiverWireEntry,
  WarRoomStage,
} from '../../types/game';
import { addDaysIso, computeTeamOvr, formatMillions, formatMoney } from '../../utils/format';
import { consumeTpeList, findBestTpeForAbsorption, getActiveDpe, getActiveTeamTpes } from '../cba/cbaRulesEngine';
import { buildInitialStanceMap, detectMidSeasonMarketShifts } from './gmTendencyEngine';
import { getDaysUntilDeadline, getTeamLiveStance, getTradeDeadlineDate } from '../cba/tradeEngine';

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T12:00:00Z`).getTime();
  const b = new Date(`${toIso}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86_400_000);
}

const INSIDERS = [
  'Shams Charania (ESPN)',
  'Marc Stein (The Stein Line)',
  'Jake Fischer (Yahoo Sports)',
  'Brian Windhorst (ESPN)',
  'Chris Haynes (NBA Insider)',
] as const;

export function getBuyoutEligibilityDate(seasonStartYear: number): string {
  return `${seasonStartYear + 1}-03-01`;
}

export function computeWarRoomStage(currentDate: string, seasonStartYear: number): WarRoomStage {
  const deadline = getTradeDeadlineDate(seasonStartYear);
  const buyoutClose = `${seasonStartYear + 1}-03-15`;
  const offseasonOpen = `${seasonStartYear + 1}-06-25`;

  if (currentDate >= offseasonOpen) return 'pre_deadline';
  if (currentDate > buyoutClose) return 'closed';
  if (currentDate > deadline) return 'buyout_season';

  const daysLeft = getDaysUntilDeadline(currentDate, seasonStartYear);
  if (daysLeft === 0) return 'deadline_day';
  if (daysLeft > 0 && daysLeft <= 7) return 'panic_window';
  return 'pre_deadline';
}

/**
 * Authentic NBA Waiver Claim Priority Order:
 * Reverse standings order (lowest win% holds #1 claim priority).
 */
export function computeWaiverPriorityOrder(teams: Team[]): string[] {
  return [...teams]
    .sort((a, b) => {
      const gpA = a.wins + a.losses;
      const gpB = b.wins + b.losses;
      const wpA = gpA > 0 ? a.wins / gpA : 0.5;
      const wpB = gpB > 0 ? b.wins / gpB : 0.5;
      if (Math.abs(wpA - wpB) > 0.0005) return wpA - wpB;
      if (a.teamOvr !== b.teamOvr) return a.teamOvr - b.teamOvr;
      return a.id.localeCompare(b.id);
    })
    .map((t) => t.id);
}

export function getTeamWaiverPriorityRank(order: string[], teamId: string): number {
  const idx = order.indexOf(teamId);
  return idx >= 0 ? idx + 1 : 30;
}

export function computeProratedVetMin(
  currentDate: string,
  seasonStartYear: number,
  cba: CBAConfig
): number {
  const seasonStart = `${seasonStartYear}-10-20`;
  const seasonEnd = `${seasonStartYear + 1}-04-14`;
  const totalDays = Math.max(1, daysBetween(seasonStart, seasonEnd));
  const remaining = Math.max(25, Math.min(totalDays, daysBetween(currentDate, seasonEnd)));
  const ratio = Math.max(0.32, Math.min(1, remaining / totalDays));
  return Math.max(950_000, Math.round(cba.vetMinCapHit * ratio));
}

export interface WaiverClaimEligibility {
  eligible: boolean;
  method: string;
  reason?: string;
  usedTpeId?: string;
  usedDpe?: boolean;
}

/**
 * Checks 2026-27 NBA CBA rules for claiming a player off the 48-hour Waiver Wire.
 * Claiming team inherits the player's existing contract via Cap Space, Minimum Salary Exception, TPE, or DPE.
 */
export function canClaimWaiverPlayer(
  team: Team,
  entry: WaiverWireEntry,
  cba: CBAConfig,
  currentDate?: string,
  seasonStartYear = 2026
): WaiverClaimEligibility {
  if (entry.status !== 'on_waivers') {
    return { eligible: false, method: '종료됨', reason: '이미 웨이버 절차가 종료된 선수입니다.' };
  }
  if (entry.waivedByTeamId === team.id) {
    return { eligible: false, method: '불가', reason: '자신이 웨이브한 선수는 웨이버 클레임할 수 없습니다.' };
  }
  const stdCount = team.players.filter((p) => !p.isTwoWay).length;
  if (stdCount >= 15) {
    return { eligible: false, method: '로스터 만석', reason: '표준 로스터(15인)가 가득 찼습니다. 먼저 선수를 웨이브하세요.' };
  }

  const salary = entry.originalSalary;
  const projected = team.payroll + salary;

  if (team.hardCap === '1st' && projected > cba.firstApron) {
    return {
      eligible: false,
      method: '1st 하드캡 초과',
      reason: `클레임 시 페이롤(${formatMillions(projected)})이 1st Apron 하드캡(${formatMillions(cba.firstApron)})을 초과합니다.`,
    };
  }
  if (team.hardCap === '2nd' && projected > cba.secondApron) {
    return {
      eligible: false,
      method: '2nd 하드캡 초과',
      reason: `클레임 시 페이롤(${formatMillions(projected)})이 2nd Apron 하드캡(${formatMillions(cba.secondApron)})을 초과합니다.`,
    };
  }

  const capSpace = Math.max(0, cba.salaryCap - team.payroll);
  if (capSpace >= salary) {
    return { eligible: true, method: `캡 스페이스 흡수 (${formatMillions(salary)})` };
  }

  if (salary <= Math.round(cba.vetMinCapHit * 1.25)) {
    return { eligible: true, method: '미니멈 샐러리 예외 흡수' };
  }

  // Phase 26 CBA: 보유 트레이드 예외조항(TPE)으로 웨이버 원계약 흡수 가능
  const tpeDate = currentDate ?? entry.waivedDate;
  const matchedTpe = findBestTpeForAbsorption({
    team,
    incomingSalary: salary,
    outgoingSalary: 0,
    cba,
    currentDate: tpeDate,
    currentSeasonStartYear: seasonStartYear,
  });
  if (matchedTpe) {
    return {
      eligible: true,
      method: `TPE 흡수 (${formatMillions(matchedTpe.amount)} TPE)`,
      usedTpeId: matchedTpe.id,
    };
  }

  // Phase 27 CBA: 보유 부상 예외조항(DPE)으로 1년 만기 웨이버 원계약 흡수 가능
  if (entry.player.isExpiring) {
    const dpeCheck = getActiveDpe({
      team,
      cba,
      currentDate: tpeDate,
      incomingSalary: salary,
    });
    if (dpeCheck.dpe && dpeCheck.usable) {
      return {
        eligible: true,
        method: `DPE 부상 예외 흡수 (${formatMillions(dpeCheck.dpe.amount)} DPE)`,
        usedDpe: true,
      };
    }
  }

  return {
    eligible: false,
    method: '캡 스페이스·TPE·DPE 부족',
    reason: `원계약(${formatMillions(salary)})을 흡수할 캡 스페이스(${formatMillions(capSpace)}) 또는 가용 TPE/DPE가 부족합니다. 웨이버 통과 후 바이아웃/FA 시장에서 영입을 노리세요.`,
  };
}

export interface BuyoutSignEligibility {
  eligible: boolean;
  proratedSalary: number;
  apronBlocked: boolean;
  reason?: string;
}

/**
 * Enforces the authentic 2023 / 2026-27 NBA CBA Apron Buyout Rule:
 * Any team at or above the 1st Apron (1st Apron OR 2nd Apron) is PROHIBITED
 * from signing a bought-out / waived player whose previous salary exceeded the Non-Taxpayer MLE.
 */
export function canSignBuyoutPlayer(
  team: Team,
  candidate: BuyoutCandidate,
  cba: CBAConfig,
  currentDate: string,
  seasonStartYear: number
): BuyoutSignEligibility {
  const proratedSalary = computeProratedVetMin(currentDate, seasonStartYear, cba);

  if (candidate.status !== 'available') {
    return {
      eligible: false,
      proratedSalary,
      apronBlocked: false,
      reason: '이미 타 구단과 계약이 완료된 선수입니다.',
    };
  }

  if (candidate.prevTeamId === team.id) {
    return {
      eligible: false,
      proratedSalary,
      apronBlocked: false,
      reason: 'NBA CBA 규정상 동일 시즌 내 자팀이 바이아웃/웨이브한 선수를 재영입할 수 없습니다.',
    };
  }

  const isOverFirstApron = team.payroll >= cba.firstApron;
  const isOverSecondApron = team.payroll >= cba.secondApron;
  if (isOverFirstApron && candidate.previousSalary > cba.nonTaxMle) {
    const tierText = isOverSecondApron ? '2nd Apron 초과' : '1st Apron 초과';
    return {
      eligible: false,
      proratedSalary,
      apronBlocked: true,
      reason: `CBA 에이프런 바이아웃 제한 (${tierText}): 직전 연봉(${formatMillions(candidate.previousSalary)})이 Non-Tax MLE(${formatMillions(cba.nonTaxMle)})를 초과해 영입할 수 없습니다.`,
    };
  }

  const stdCount = team.players.filter((p) => !p.isTwoWay).length;
  if (stdCount >= 15) {
    return {
      eligible: false,
      proratedSalary,
      apronBlocked: false,
      reason: '표준 로스터(15인)가 가득 찼습니다. 먼저 로스터 자리를 확보하세요.',
    };
  }

  const projected = team.payroll + proratedSalary;
  if (team.hardCap === '1st' && projected > cba.firstApron) {
    return {
      eligible: false,
      proratedSalary,
      apronBlocked: false,
      reason: '1st Apron 하드캡 초과로 영입할 수 없습니다.',
    };
  }
  if (team.hardCap === '2nd' && projected > cba.secondApron) {
    return {
      eligible: false,
      proratedSalary,
      apronBlocked: false,
      reason: '2nd Apron 하드캡 초과로 영입할 수 없습니다.',
    };
  }

  return { eligible: true, proratedSalary, apronBlocked: false };
}

export function buildDeadlineRumors(
  teams: Team[],
  userTeamId: string | null,
  currentDate: string,
  seasonStartYear: number,
  count = 4
): DeadlineRumorItem[] {
  const stage = computeWarRoomStage(currentDate, seasonStartYear);
  const daysLeft = getDaysUntilDeadline(currentDate, seasonStartYear);

  const buyers = teams
    .filter((t) => t.id !== userTeamId && getTeamLiveStance(t, teams) === 'Buyer')
    .sort((a, b) => b.teamOvr - a.teamOvr);
  const sellers = teams
    .filter((t) => t.id !== userTeamId && getTeamLiveStance(t, teams) === 'Seller')
    .sort((a, b) => a.wins - b.wins);

  const rumors: DeadlineRumorItem[] = [];
  const seedBase = hashStr(`${currentDate}-${seasonStartYear}-${stage}`);

  for (let i = 0; i < Math.min(count, Math.max(sellers.length, 1)); i++) {
    const seller = sellers[(seedBase + i) % Math.max(1, sellers.length)] ?? teams[i % teams.length];
    const buyer = buyers[(seedBase + i * 3) % Math.max(1, buyers.length)] ?? teams[(i + 5) % teams.length];
    if (!seller || !buyer || seller.id === buyer.id) continue;

    const vet =
      seller.players
        .filter((p) => !p.isTwoWay && (p.isExpiring || p.age >= 27) && p.ovr >= 75)
        .sort((a, b) => b.ovr - a.ovr)[0] ??
      seller.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr)[0];
    if (!vet) continue;

    const reporter = INSIDERS[(seedBase + i) % INSIDERS.length];

    if (stage === 'buyout_season') {
      rumors.push({
        id: `rumor-${currentDate}-${i}-${seller.id}`,
        date: currentDate,
        urgency: i === 0 ? 'breaking' : 'hot',
        reporter,
        headline: `[바이아웃 레이더] ${seller.abbr}, 베테랑 ${vet.name}(${vet.pos}·OVR ${vet.ovr}) 바이아웃 협상 착수`,
        detail: `데드라인 이후 리빌딩 노선을 확정한 ${seller.name}이 만기 베테랑 ${vet.name}(연봉 ${formatMillions(vet.salary)})과 바이아웃 조건을 조율 중이며, ${buyer.abbr} 등 우승 경쟁팀들이 예의주시하고 있습니다.`,
        involvedTeams: [seller.id, buyer.id],
      });
    } else if (stage === 'deadline_day' || stage === 'panic_window') {
      rumors.push({
        id: `rumor-${currentDate}-${i}-${seller.id}`,
        date: currentDate,
        urgency: stage === 'deadline_day' || i === 0 ? 'breaking' : 'hot',
        reporter,
        headline: `[데드라인 D-${Math.max(0, daysLeft)}] ${buyer.abbr}, ${seller.abbr} ${vet.name} 영입 위해 1R/2R 픽 패키지 타진`,
        detail: `마감 시한이 임박하면서 셀러 ${seller.abbr}의 요구치가 낮아지는 분위기입니다. ${buyer.name} 프런트가 ${vet.name}(${formatMillions(vet.salary)}) 영입을 위한 다각도 트레이드 시나리오를 검토 중입니다.`,
        involvedTeams: [buyer.id, seller.id],
      });
    } else {
      rumors.push({
        id: `rumor-${currentDate}-${i}-${seller.id}`,
        date: currentDate,
        urgency: i === 0 ? 'hot' : 'buzz',
        reporter,
        headline: `[트레이드 소식] ${seller.abbr}, ${vet.name} 문의 수용 의사 — ${buyer.abbr} 관심 표명`,
        detail: `${seller.name}(${seller.wins}승 ${seller.losses}패)이 미래 드래프트 자산 확보를 목표로 베테랑 문의를 열어두고 있으며, 컨텐더 ${buyer.name}이 벤치·선발 보강 카드로 주시 중입니다.`,
        involvedTeams: [seller.id, buyer.id],
      });
    }
  }

  return rumors;
}

export function createInitialDeadlineMarketState(
  teams: Team[],
  userTeamId: string | null,
  season: string,
  currentDate: string,
  seasonStartYear: number
): DeadlineMarketState {
  return {
    season,
    deadlineDate: getTradeDeadlineDate(seasonStartYear),
    buyoutEligibilityDate: getBuyoutEligibilityDate(seasonStartYear),
    warRoomStage: computeWarRoomStage(currentDate, seasonStartYear),
    waiverWire: [],
    buyoutMarket: [],
    rumors: buildDeadlineRumors(teams, userTeamId, currentDate, seasonStartYear, 4),
    waiverPriorityOrder: computeWaiverPriorityOrder(teams),
    lastProcessedDate: currentDate,
    deadlineWaveTriggered: false,
    buyoutWaveTriggered: false,
    lastKnownStances: buildInitialStanceMap(teams),
    marketShifts: [],
    fireSaleTeamIds: [],
  };
}

export function createWaiverEntry(
  team: Team,
  player: Player,
  waivedDate: string,
  reason: 'waived' | 'buyout_waived',
  forgivenAmount?: number
): WaiverWireEntry {
  return {
    id: `waiver-${waivedDate}-${team.id}-${player.id}`,
    player: { ...player, gLeagueAssigned: false, gLeagueAdaptationGames: 0 },
    waivedByTeamId: team.id,
    waivedByAbbr: team.abbr,
    waivedDate,
    expiresDate: addDaysIso(waivedDate, 2), // Authentic 48-hour waiver window
    originalSalary: player.salary,
    reason,
    forgivenAmount,
    claimTeamIds: [],
    status: 'on_waivers',
  };
}

export function toggleUserWaiverClaimOnMarket(
  market: DeadlineMarketState,
  entryId: string,
  userTeamId: string
): { market: DeadlineMarketState; claimed: boolean } {
  let claimed = false;
  const nextWire = market.waiverWire.map((entry) => {
    if (entry.id !== entryId || entry.status !== 'on_waivers') return entry;
    const exists = entry.claimTeamIds.includes(userTeamId);
    claimed = !exists;
    return {
      ...entry,
      claimTeamIds: exists
        ? entry.claimTeamIds.filter((id) => id !== userTeamId)
        : [...entry.claimTeamIds, userTeamId],
    };
  });
  return { market: { ...market, waiverWire: nextWire }, claimed };
}

/**
 * User GM negotiates a buyout with an eligible expiring veteran on their own roster.
 * Saves 15%~24% dead cap vs raw waiving and sends the player onto the 48-hour Waiver Wire.
 */
export function negotiateUserPlayerBuyout(params: {
  team: Team;
  playerId: string;
  market: DeadlineMarketState;
  currentDate: string;
  givebackPctOverride?: number;
}): {
  ok: boolean;
  error?: string;
  team: Team;
  market: DeadlineMarketState;
  forgivenAmount: number;
  deadCapAdded: number;
  playerName: string;
} {
  const { team, playerId, market, currentDate, givebackPctOverride } = params;
  const player = team.players.find((p) => p.id === playerId);
  if (!player) {
    return {
      ok: false,
      error: '선수를 찾을 수 없습니다.',
      team,
      market,
      forgivenAmount: 0,
      deadCapAdded: 0,
      playerName: '',
    };
  }
  if (player.isTwoWay) {
    return {
      ok: false,
      error: '투웨이(TW) 선수는 일반 웨이브를 사용하세요.',
      team,
      market,
      forgivenAmount: 0,
      deadCapAdded: 0,
      playerName: player.name,
    };
  }
  if (!player.isExpiring && player.salary < 6_000_000) {
    return {
      ok: false,
      error: '만기 계약이거나 연봉 $6.0M 이상인 베테랑과 바이아웃 협상이 가능합니다.',
      team,
      market,
      forgivenAmount: 0,
      deadCapAdded: 0,
      playerName: player.name,
    };
  }

  // Player gives back negotiated % (10%..30%) or default 15%..24% of salary to reach freedom on a contender
  const pct =
    givebackPctOverride !== undefined
      ? Math.max(0.1, Math.min(0.3, givebackPctOverride / 100))
      : 0.15 + ((hashStr(player.id) % 10) * 0.01);
  const forgivenAmount = Math.round(player.salary * pct);
  const deadCapAdded = Math.max(0, player.salary - forgivenAmount);

  const nextPlayers = team.players.filter((p) => p.id !== playerId);
  const nextNote =
    team.deadCapNote === '없음'
      ? `${player.name} 바이아웃 (${formatMillions(deadCapAdded)})`
      : `${team.deadCapNote}, ${player.name} 바이아웃 (${formatMillions(deadCapAdded)})`;

  const nextTeam: Team = {
    ...team,
    players: nextPlayers,
    payroll: nextPlayers.filter((p) => !p.isTwoWay).reduce((sum, p) => sum + p.salary, 0) + team.deadCap + deadCapAdded,
    deadCap: team.deadCap + deadCapAdded,
    deadCapNote: nextNote,
    teamOvr: computeTeamOvr(nextPlayers),
    starterIds: team.starterIds?.filter((id) => id !== playerId),
  };

  const entry = createWaiverEntry(team, player, currentDate, 'buyout_waived', forgivenAmount);
  const nextMarket: DeadlineMarketState = {
    ...market,
    waiverWire: [entry, ...market.waiverWire].slice(0, 40),
  };

  return {
    ok: true,
    team: nextTeam,
    market: nextMarket,
    forgivenAmount,
    deadCapAdded,
    playerName: player.name,
  };
}

function buildBuyoutCandidateFromWaiver(
  entry: WaiverWireEntry,
  teams: Team[],
  cba: CBAConfig,
  buyoutDate: string,
  seasonStartYear: number
): BuyoutCandidate {
  const eligibilityCutoff = getBuyoutEligibilityDate(seasonStartYear);
  const playoffEligible = entry.waivedDate <= eligibilityCutoff;

  // Find up to 4 contending AI teams that are legally allowed under the Apron Buyout Rule
  const interestTeamIds = teams
    .filter((t) => {
      if (t.id === entry.waivedByTeamId) return false;
      const stance = getTeamLiveStance(t, teams);
      if (stance === 'Seller') return false;
      if (t.payroll >= cba.firstApron && entry.originalSalary > cba.nonTaxMle) return false;
      return t.players.filter((p) => !p.isTwoWay).length < 15;
    })
    .sort((a, b) => b.wins - a.wins || b.teamOvr - a.teamOvr)
    .slice(0, 4)
    .map((t) => t.id);

  return {
    id: `buyout-${buyoutDate}-${entry.player.id}`,
    player: entry.player,
    prevTeamId: entry.waivedByTeamId,
    prevTeamAbbr: entry.waivedByAbbr,
    previousSalary: entry.originalSalary,
    forgivenAmount: entry.forgivenAmount ?? Math.round(entry.originalSalary * 0.16),
    buyoutDate,
    playoffEligible,
    interestTeamIds,
    status: 'available',
  };
}

/**
 * Signs an available Buyout Market veteran for the user's team after enforcing all 2026-27 CBA rules.
 */
export function signBuyoutMarketPlayer(params: {
  market: DeadlineMarketState;
  teams: Team[];
  userTeamId: string;
  candidateId: string;
  cba: CBAConfig;
  currentDate: string;
  seasonStartYear: number;
}): {
  ok: boolean;
  error?: string;
  market: DeadlineMarketState;
  teams: Team[];
  signedPlayer?: Player;
  proratedSalary?: number;
} {
  const { market, teams, userTeamId, candidateId, cba, currentDate, seasonStartYear } = params;
  const teamIdx = teams.findIndex((t) => t.id === userTeamId);
  const cand = market.buyoutMarket.find((c) => c.id === candidateId);
  if (teamIdx < 0 || !cand) {
    return { ok: false, error: '바이아웃 대상을 찾을 수 없습니다.', market, teams };
  }

  const team = teams[teamIdx];
  const check = canSignBuyoutPlayer(team, cand, cba, currentDate, seasonStartYear);
  if (!check.eligible) {
    return { ok: false, error: check.reason ?? '영입 조건을 충족하지 않습니다.', market, teams };
  }

  const signedPlayer: Player = {
    ...cand.player,
    id: `${team.abbr.toLowerCase()}-bo-${cand.player.id.replace(/[^a-z0-9]/gi, '').slice(-10)}`,
    salary: check.proratedSalary,
    contract: `1yr ${formatMillions(check.proratedSalary)} (Buyout Min)`,
    isTwoWay: false,
    isExpiring: true,
    gLeagueAssigned: false,
    gLeagueAdaptationGames: 0,
  };

  const nextPlayers = [...team.players, signedPlayer];
  const nextTeam: Team = {
    ...team,
    players: nextPlayers,
    payroll: team.payroll + check.proratedSalary,
    teamOvr: computeTeamOvr(nextPlayers),
  };

  const nextTeams = [...teams];
  nextTeams[teamIdx] = nextTeam;

  const nextMarket: DeadlineMarketState = {
    ...market,
    buyoutMarket: market.buyoutMarket.map((c) =>
      c.id === candidateId
        ? { ...c, status: 'signed' as const, signedByTeamId: userTeamId, signedDate: currentDate }
        : c
    ),
  };

  return {
    ok: true,
    market: nextMarket,
    teams: nextTeams,
    signedPlayer,
    proratedSalary: check.proratedSalary,
  };
}

/**
 * Advances the Deadline War Room, 48-hour Waiver Wire resolution, AI waiver drops,
 * and post-deadline Buyout Market wave during calendar simulation.
 */
export function advanceDeadlineMarket(params: {
  market: DeadlineMarketState;
  teams: Team[];
  freeAgents: FreeAgent[];
  userTeamId: string | null;
  cba: CBAConfig;
  prevDate: string;
  currentDate: string;
  seasonStartYear: number;
  newInbox: InboxMessage[];
  newLogs: ActivityLog[];
}): {
  market: DeadlineMarketState;
  teams: Team[];
  freeAgents: FreeAgent[];
  newFireSaleTeamIds: string[];
  newShiftsCount: number;
} {
  const {
    market,
    teams,
    freeAgents,
    userTeamId,
    cba,
    prevDate,
    currentDate,
    seasonStartYear,
    newInbox,
    newLogs,
  } = params;

  const nextTeams = teams.map((t) => ({ ...t, players: [...t.players] }));
  let nextFreeAgents = [...freeAgents];
  const priorityOrder = computeWaiverPriorityOrder(nextTeams);
  const stage = computeWarRoomStage(currentDate, seasonStartYear);
  const deadlineDate = getTradeDeadlineDate(seasonStartYear);
  const buyoutEligibilityDate = getBuyoutEligibilityDate(seasonStartYear);

  let nextWire = market.waiverWire.map((w) => ({ ...w, claimTeamIds: [...w.claimTeamIds] }));
  let nextBuyouts = market.buyoutMarket.map((b) => ({ ...b, interestTeamIds: [...b.interestTeamIds] }));
  let nextRumors = [...market.rumors];
  let deadlineWaveTriggered = market.deadlineWaveTriggered;
  let buyoutWaveTriggered = market.buyoutWaveTriggered;

  // 1) Resolve any 48-hour Waiver Wire entries that reached expiresDate
  for (let i = 0; i < nextWire.length; i++) {
    const entry = nextWire[i];
    if (entry.status !== 'on_waivers' || currentDate < entry.expiresDate) continue;

    // Gather eligible AI claimants (cap-space or min-exception teams needing a solid player)
    const claimants = new Set<string>(entry.claimTeamIds);
    for (const t of nextTeams) {
      if (t.id === userTeamId || t.id === entry.waivedByTeamId) continue;
      if (entry.player.ovr < 75) continue;
      const check = canClaimWaiverPlayer(t, entry, cba, currentDate, seasonStartYear);
      if (!check.eligible) continue;
      const h = hashStr(`${entry.id}-${t.id}`) % 100;
      const claimChance = entry.player.ovr >= 78 ? 28 : 14;
      if (h < claimChance) {
        claimants.add(t.id);
      }
    }

    // Re-validate all claimants in strict reverse-standings waiver priority order
    let winnerTeamId: string | null = null;
    let winnerUsedTpeId: string | undefined;
    let winnerUsedDpe = false;
    for (const tid of priorityOrder) {
      if (!claimants.has(tid)) continue;
      const teamObj = nextTeams.find((t) => t.id === tid);
      if (!teamObj) continue;
      const wChk = canClaimWaiverPlayer(teamObj, entry, cba, currentDate, seasonStartYear);
      if (wChk.eligible) {
        winnerTeamId = tid;
        winnerUsedTpeId = wChk.usedTpeId;
        winnerUsedDpe = Boolean(wChk.usedDpe);
        break;
      }
    }

    if (winnerTeamId) {
      const winnerIdx = nextTeams.findIndex((t) => t.id === winnerTeamId);
      const prevIdx = nextTeams.findIndex((t) => t.id === entry.waivedByTeamId);
      const winner = nextTeams[winnerIdx];
      if (winnerUsedTpeId) {
        const curTpes = getActiveTeamTpes(winner, currentDate);
        winner.tradeExceptions = consumeTpeList(curTpes, winnerUsedTpeId, entry.originalSalary);
      }
      if (winnerUsedDpe && winner.disabledPlayerException) {
        winner.disabledPlayerException = {
          ...winner.disabledPlayerException,
          used: true,
          usedOnPlayerName: entry.player.name,
        };
      }
      const claimedPlayer: Player = {
        ...entry.player,
        id: `${winner.abbr.toLowerCase()}-wv-${entry.player.id.replace(/[^a-z0-9]/gi, '').slice(-10)}`,
        gLeagueAssigned: false,
        gLeagueAdaptationGames: 0,
      };
      winner.players = [...winner.players, claimedPlayer];
      winner.payroll += entry.originalSalary;
      winner.teamOvr = computeTeamOvr(winner.players);

      // Offset waiving team's dead cap when another team claims the contract!
      if (prevIdx >= 0) {
        const relief = Math.min(nextTeams[prevIdx].deadCap, entry.originalSalary);
        nextTeams[prevIdx].deadCap = Math.max(0, nextTeams[prevIdx].deadCap - relief);
        nextTeams[prevIdx].payroll = Math.max(
          0,
          nextTeams[prevIdx].players.filter((p) => !p.isTwoWay).reduce((s, p) => s + p.salary, 0) +
            nextTeams[prevIdx].deadCap
        );
      }

      nextWire[i] = {
        ...entry,
        status: 'claimed',
        claimedByTeamId: winnerTeamId,
        resolvedDate: currentDate,
      };

      const priorityRank = getTeamWaiverPriorityRank(priorityOrder, winnerTeamId);
      newLogs.unshift({
        id: `log-waiver-claim-${currentDate}-${entry.player.id}`,
        date: currentDate,
        type: 'signing',
        message: `[웨이버 클레임] ${winner.abbr}(우선권 #${priorityRank}), ${entry.player.name}(OVR ${entry.player.ovr} · ${formatMillions(entry.originalSalary)}) 영입 완료!`,
      });

      if (winnerTeamId === userTeamId || entry.claimTeamIds.includes(userTeamId ?? '')) {
        const won = winnerTeamId === userTeamId;
        newInbox.unshift({
          id: `msg-waiver-res-${entry.id}`,
          date: currentDate,
          category: 'assistant',
          senderName: 'NBA 리그 사무국 (웨이버 데스크)',
          senderRole: 'Waiver Wire Desk',
          subject: won
            ? `[웨이버 클레임 성공] ${entry.player.name} 영입 확정!`
            : `[웨이버 클레임 불발] ${winner.abbr}이 ${entry.player.name} 우선 영입`,
          body: won
            ? `웨이버 우선권 #${priorityRank} 순위로 ${entry.player.name}(${entry.player.pos} · OVR ${entry.player.ovr})의 원계약(${formatMoney(entry.originalSalary)}) 클레임에 성공했습니다.`
            : `${entry.player.name} 클레임 경쟁에서 더 높은 역성적 우선권(#${priorityRank})을 보유한 ${winner.name}이 선수를 데려갔습니다.`,
          read: false,
          requiresAction: false,
          quickLinkTab: 'trade',
          quickLinkLabel: '웨이버 와이어 확인',
        });
      }
    } else {
      // Cleared waivers unclaimed!
      nextWire[i] = {
        ...entry,
        status: 'cleared',
        resolvedDate: currentDate,
      };

      const entersBuyout =
        entry.reason === 'buyout_waived' ||
        (entry.originalSalary >= 6_000_000 && entry.player.age >= 27 && entry.player.ovr >= 73);

      if (entersBuyout) {
        const buyoutCand = buildBuyoutCandidateFromWaiver(
          entry,
          nextTeams,
          cba,
          currentDate,
          seasonStartYear
        );
        if (!nextBuyouts.some((b) => b.player.name === buyoutCand.player.name && b.status === 'available')) {
          nextBuyouts.unshift(buyoutCand);
          newLogs.unshift({
            id: `log-buyout-clear-${currentDate}-${entry.player.id}`,
            date: currentDate,
            type: 'waive',
            message: `[바이아웃 마켓 합류] ${entry.player.name}(OVR ${entry.player.ovr} · 직전 ${formatMillions(entry.originalSalary)}) 48시간 웨이버 통과 → 바이아웃 FA 등록`,
          });
        }
      } else {
        const faEntry: FreeAgent = {
          id: `fa-cleared-${currentDate}-${entry.player.id}`,
          name: entry.player.name,
          pos: entry.player.pos,
          age: entry.player.age,
          expectedDeal: 'Vet Min',
          askingSalary: cba.vetMinCapHit,
          draft: entry.player.draft,
          note: `${entry.waivedByAbbr} 웨이버 통과`,
          ovr: entry.player.ovr,
          ratings: entry.player.ratings,
        };
        nextFreeAgents = [faEntry, ...nextFreeAgents];
      }
    }
  }

  // 2) Organic AI Waiver Wire activity during regular season (keep wire alive!)
  const regularStart = `${seasonStartYear}-11-01`;
  const activeWaiversCount = nextWire.filter((w) => w.status === 'on_waivers').length;
  if (currentDate >= regularStart && currentDate <= `${seasonStartYear + 1}-03-10` && activeWaiversCount < 2) {
    const elapsed = Math.max(1, daysBetween(prevDate, currentDate));
    const triggerRoll = hashStr(`ai-waive-${currentDate}-${nextWire.length}`) % 100;
    const chance = stage === 'buyout_season' ? 65 : stage === 'panic_window' || stage === 'deadline_day' ? 45 : Math.min(35, elapsed * 5);

    if (triggerRoll < chance) {
      const candidateTeam = nextTeams
        .filter((t) => {
          if (t.id === userTeamId) return false;
          const std = t.players.filter((p) => !p.isTwoWay);
          return std.length >= 14;
        })
        .sort((a, b) => (hashStr(`${currentDate}-${a.id}`) % 97) - (hashStr(`${currentDate}-${b.id}`) % 97))[0];

      if (candidateTeam) {
        const dropTarget = candidateTeam.players
          .filter((p) => !p.isTwoWay && p.ovr >= 71 && p.ovr <= 77 && (p.isExpiring || p.salary <= 5_000_000))
          .sort((a, b) => a.ovr - b.ovr)[0];

        if (dropTarget && !nextWire.some((w) => w.player.name === dropTarget.name)) {
          candidateTeam.players = candidateTeam.players.filter((p) => p.id !== dropTarget.id);
          candidateTeam.deadCap += dropTarget.salary;
          candidateTeam.teamOvr = computeTeamOvr(candidateTeam.players);

          const entry = createWaiverEntry(candidateTeam, dropTarget, currentDate, 'waived');
          nextWire.unshift(entry);
          newLogs.unshift({
            id: `log-ai-waive-${currentDate}-${dropTarget.id}`,
            date: currentDate,
            type: 'waive',
            message: `[웨이버 공시] ${candidateTeam.abbr}, ${dropTarget.name}(${dropTarget.pos} · OVR ${dropTarget.ovr} · ${formatMillions(dropTarget.salary)}) 48시간 웨이버 공시`,
          });
        }
      }
    }
  }

  // 3) Deadline Panic Window / Deadline Day Rumor & War Room Alert
  const daysToDeadline = getDaysUntilDeadline(currentDate, seasonStartYear);
  if (!deadlineWaveTriggered && daysToDeadline >= 0 && daysToDeadline <= 7 && currentDate <= deadlineDate) {
    deadlineWaveTriggered = true;
    const freshRumors = buildDeadlineRumors(nextTeams, userTeamId, currentDate, seasonStartYear, 5);
    nextRumors = [...freshRumors, ...nextRumors].slice(0, 18);

    newInbox.unshift({
      id: `msg-warroom-open-${seasonStartYear}`,
      date: currentDate,
      category: 'scouting',
      senderName: '수석 보좌관 & 트레이드 데스크',
      senderRole: 'Trade Deadline War Room',
      subject: `🔥 트레이드 데드라인 워룸 개시 (D-${daysToDeadline} · ${deadlineDate} 마감)`,
      body:
        `NBA 트레이드 데드라인까지 ${daysToDeadline}일 남았습니다!\n\n` +
        `• 셀러 구단들의 패닉 윈도우가 활성화되어 만기 계약 베테랑의 요구 가치가 낮아졌습니다.\n` +
        `• [트레이드 & 바이아웃 → 데드라인 워룸]에서 라이벌 단장들의 긴급 오퍼와 실시간 인사이더 루머를 확인하고, '긴급 전화 돌리기'로 새 오퍼를 끌어올 수 있습니다.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'trade',
      quickLinkLabel: '데드라인 워룸 입장',
    });
  }

  // 4) Post-Deadline Buyout Season Wave (Feb 5 ~ Mar 1):
  // Rebuilding/Seller AI teams negotiate buyouts with 4-5 veterans (mix of >MLE and <=MLE salaries!)
  if (
    !buyoutWaveTriggered &&
    currentDate > deadlineDate &&
    currentDate <= buyoutEligibilityDate
  ) {
    buyoutWaveTriggered = true;
    const sellerTeams = nextTeams
      .filter((t) => t.id !== userTeamId && getTeamLiveStance(t, nextTeams) !== 'Buyer')
      .sort((a, b) => a.wins - b.wins);

    const pickedAboveMle: { team: Team; player: Player }[] = [];
    const pickedBelowMle: { team: Team; player: Player }[] = [];

    for (const t of sellerTeams) {
      const stdCount = t.players.filter((p) => !p.isTwoWay).length;
      if (stdCount <= 11) continue;

      const vets = t.players
        .filter(
          (p) =>
            !p.isTwoWay &&
            p.age >= 28 &&
            p.ovr >= 74 &&
            p.ovr <= 83 &&
            (p.isExpiring || p.age >= 31) &&
            !p.contract.toUpperCase().includes('NTC')
        )
        .sort((a, b) => b.ovr - a.ovr);

      for (const v of vets) {
        if (v.salary > cba.nonTaxMle && pickedAboveMle.length < 2 && !pickedAboveMle.some((x) => x.team.id === t.id)) {
          pickedAboveMle.push({ team: t, player: v });
          break;
        }
        if (
          v.salary >= 4_500_000 &&
          v.salary <= cba.nonTaxMle &&
          pickedBelowMle.length < 3 &&
          !pickedBelowMle.some((x) => x.team.id === t.id)
        ) {
          pickedBelowMle.push({ team: t, player: v });
          break;
        }
      }
      if (pickedAboveMle.length >= 2 && pickedBelowMle.length >= 3) break;
    }

    const waveList = [...pickedAboveMle, ...pickedBelowMle];
    const buyoutNames: string[] = [];

    waveList.forEach(({ team, player }, idx) => {
      team.players = team.players.filter((p) => p.id !== player.id);
      const forgiven = Math.round(player.salary * 0.18);
      const deadAdded = Math.max(0, player.salary - forgiven);
      team.deadCap += deadAdded;
      team.payroll = team.players.filter((p) => !p.isTwoWay).reduce((s, p) => s + p.salary, 0) + team.deadCap;
      team.teamOvr = computeTeamOvr(team.players);

      buyoutNames.push(`${player.name}(${team.abbr}·OVR ${player.ovr}·${formatMillions(player.salary)})`);

      // First 3 immediately cleared onto Buyout Market so the user sees immediate live targets,
      // and the remaining 1-2 sit on the 48-hour Waiver Wire so both boards shine!
      if (idx < 3) {
        const syntheticEntry = createWaiverEntry(team, player, addDaysIso(currentDate, -2), 'buyout_waived', forgiven);
        const clearedEntry: WaiverWireEntry = {
          ...syntheticEntry,
          status: 'cleared',
          resolvedDate: currentDate,
        };
        nextWire.unshift(clearedEntry);
        const cand = buildBuyoutCandidateFromWaiver(clearedEntry, nextTeams, cba, currentDate, seasonStartYear);
        nextBuyouts.unshift(cand);
      } else {
        const liveEntry = createWaiverEntry(team, player, currentDate, 'buyout_waived', forgiven);
        nextWire.unshift(liveEntry);
      }
    });

    if (waveList.length > 0) {
      const buyoutRumors = buildDeadlineRumors(nextTeams, userTeamId, currentDate, seasonStartYear, 4);
      nextRumors = [...buyoutRumors, ...nextRumors].slice(0, 18);

      newLogs.unshift({
        id: `log-buyout-wave-${currentDate}`,
        date: currentDate,
        type: 'system',
        message: `[바이아웃 마켓 개장] ${waveList.length}명의 베테랑이 바이아웃 시장·웨이버에 합류했습니다! (3월 1일 이전 웨이브 시 PO 출전 가능)`,
      });

      newInbox.unshift({
        id: `msg-buyout-wave-${seasonStartYear}`,
        date: currentDate,
        category: 'scouting',
        senderName: 'NBA 바이아웃 마켓 리포트',
        senderRole: 'Pro Personnel Department',
        subject: `💼 포스트 데드라인 바이아웃 마켓 개장! (${waveList.length}명 합류)`,
        body:
          `트레이드 데드라인 종료와 함께 리빌딩 구단들의 베테랑 바이아웃이 본격화되었습니다.\n\n` +
          `▶ 주요 바이아웃·웨이버 선수:\n• ${buyoutNames.join('\n• ')}\n\n` +
          `⚠️ 2026-27 CBA 규정 주의: 1st/2nd Apron 초과 구단은 직전 연봉이 Non-Tax MLE(${formatMillions(cba.nonTaxMle)})를 초과하는 바이아웃 선수를 영입할 수 없습니다. 플레이오프 출전 자격은 3월 1일(${buyoutEligibilityDate}) 이전 웨이브 선수에게만 부여됩니다.`,
        read: false,
        requiresAction: false,
        quickLinkTab: 'trade',
        quickLinkLabel: '바이아웃 마켓 보기',
      });
    }
  }

  // 5) AI contender buyout signings (after candidate sits 4+ days on buyout market)
  for (let i = 0; i < nextBuyouts.length; i++) {
    const cand = nextBuyouts[i];
    if (cand.status !== 'available') continue;
    const daysOnMarket = daysBetween(cand.buyoutDate, currentDate);
    if (daysOnMarket < 4) continue;

    const signRoll = hashStr(`bo-sign-${cand.id}-${currentDate}`) % 100;
    if (signRoll >= 32) continue;

    const suitor = cand.interestTeamIds
      .map((tid) => nextTeams.find((t) => t.id === tid))
      .find(
        (t): t is Team =>
          Boolean(t) &&
          t!.id !== userTeamId &&
          canSignBuyoutPlayer(t!, cand, cba, currentDate, seasonStartYear).eligible
      );

    if (suitor) {
      const prorated = computeProratedVetMin(currentDate, seasonStartYear, cba);
      const signedPlayer: Player = {
        ...cand.player,
        id: `${suitor.abbr.toLowerCase()}-bo-${cand.player.id.replace(/[^a-z0-9]/gi, '').slice(-10)}`,
        salary: prorated,
        contract: `1yr ${formatMillions(prorated)} (Buyout Min)`,
        isTwoWay: false,
        isExpiring: true,
      };
      suitor.players = [...suitor.players, signedPlayer];
      suitor.payroll += prorated;
      suitor.teamOvr = computeTeamOvr(suitor.players);

      nextBuyouts[i] = {
        ...cand,
        status: 'signed',
        signedByTeamId: suitor.id,
        signedDate: currentDate,
      };

      newLogs.unshift({
        id: `log-ai-buyout-sign-${currentDate}-${cand.player.id}`,
        date: currentDate,
        type: 'signing',
        message: `[바이아웃 영입] ${suitor.abbr}, 바이아웃 베테랑 ${cand.player.name}(OVR ${cand.player.ovr}) 영입 (${formatMillions(prorated)})`,
      });
    }
  }

  // Refresh rumors periodically if stale (> 10 days)
  const lastRumorDate = nextRumors[0]?.date;
  if (!lastRumorDate || daysBetween(lastRumorDate, currentDate) >= 10) {
    const fresh = buildDeadlineRumors(nextTeams, userTeamId, currentDate, seasonStartYear, 3);
    nextRumors = [...fresh, ...nextRumors].slice(0, 18);
  }

  // 5) Phase 13B: Mid-Season AI Market Shifts (Fire-Sale / Injury Retool / Seller Pivot / Buyer Surge)
  const shiftRes = detectMidSeasonMarketShifts({
    teams: nextTeams,
    userTeamId,
    cba,
    currentDate,
    seasonStartYear,
    lastKnownStances: market.lastKnownStances,
    existingShifts: market.marketShifts,
    existingFireSaleTeamIds: market.fireSaleTeamIds,
  });
  if (shiftRes.inboxMessages.length > 0) {
    newInbox.unshift(...shiftRes.inboxMessages);
  }
  if (shiftRes.logs.length > 0) {
    newLogs.unshift(...shiftRes.logs);
  }
  if (shiftRes.rumors.length > 0) {
    nextRumors = [...shiftRes.rumors, ...nextRumors].slice(0, 18);
  }

  return {
    market: {
      ...market,
      deadlineDate,
      buyoutEligibilityDate,
      warRoomStage: stage,
      waiverWire: nextWire.slice(0, 40),
      buyoutMarket: nextBuyouts.slice(0, 30),
      rumors: nextRumors,
      waiverPriorityOrder: priorityOrder,
      lastProcessedDate: currentDate,
      deadlineWaveTriggered,
      buyoutWaveTriggered,
      lastKnownStances: shiftRes.lastKnownStances,
      marketShifts: shiftRes.marketShifts,
      fireSaleTeamIds: shiftRes.fireSaleTeamIds,
    },
    teams: shiftRes.teams,
    freeAgents: nextFreeAgents,
    newFireSaleTeamIds: shiftRes.newFireSaleTeamIds,
    newShiftsCount: shiftRes.newShifts.length,
  };
}
