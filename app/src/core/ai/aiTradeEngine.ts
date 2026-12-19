import type {
  ActivityLog,
  CBAConfig,
  InboxMessage,
  IncomingTradeOffer,
  LeagueTradeRecord,
  MultiTeamTradeProposal,
  PickProtectionType,
  Player,
  Team,
  TradeDifficulty,
  TradePickTransfer,
} from '../../types/game';
import { addDaysIso, formatMillions } from '../../utils/format';
import { findBestTpeForAbsorption } from '../cba/cbaRulesEngine';
import { formatPickTransferLabel } from '../cba/pickProtectionEngine';
import {
  applyMultiTeamTrade,
  evaluateMultiTeamTradeAI,
  getDaysUntilDeadline,
  getTeamLiveStance,
  getTradablePicks,
  getTradeDeadlineDate,
  type LiveTradeStance,
  pickTradeValue,
  playerTradeValue,
  type TradePickItem,
  validateMultiTeamTradeCBA,
} from '../cba/tradeEngine';

type PickDraftOption = {
  pick: TradePickItem;
  protection?: PickProtectionType;
  isSwap?: boolean;
};

function buildRealisticPickOptions(
  picks: TradePickItem[],
  direction: string
): PickDraftOption[][] {
  const firsts = picks.filter((pk) => pk.round === '1R');
  const seconds = picks.filter((pk) => pk.round === '2R');
  const isRebuilder = direction.includes('Rebuilder');
  const combos: PickDraftOption[][] = [[]];
  if (seconds[0]) combos.push([{ pick: seconds[0] }]);
  if (firsts[0]) {
    // 픽 스왑 권리 (스테피언 룰 미위반 · 저렴한 1R 카드)
    combos.push([{ pick: firsts[0], isSwap: true }]);
    // 보호 1R (리빌더는 로터리/Top-10 보호 선호, 컨텐더는 Top-4/비보호 가능)
    combos.push([{ pick: firsts[0], protection: isRebuilder ? 'lottery' : 'top10' }]);
    combos.push([{ pick: firsts[0], protection: 'top4' }]);
    combos.push([{ pick: firsts[0], protection: 'unprotected' }]);
    if (seconds[0]) {
      combos.push([{ pick: firsts[0], protection: 'top10' }, { pick: seconds[0] }]);
      combos.push([{ pick: firsts[0], protection: 'unprotected' }, { pick: seconds[0] }]);
    }
  }
  return combos;
}

export interface TradeBlockEntry {
  teamId: string;
  teamAbbr: string;
  teamColor: string;
  stance: LiveTradeStance;
  player: Player;
  reason: string;
}

/**
 * Generates realistic league-wide Trade Block targets from Seller & Watcher AI teams.
 */
export function generateTradeBlock(teams: Team[], userTeamId: string | null): TradeBlockEntry[] {
  const entries: TradeBlockEntry[] = [];

  for (const t of teams) {
    if (t.id === userTeamId) continue;
    const stance = getTeamLiveStance(t, teams);
    if (stance === 'Buyer') continue;

    const candidates = t.players
      .filter(
        (p) =>
          !p.isTwoWay &&
          p.ovr >= 75 &&
          !(p.ovr >= 91 && p.age <= 30) &&
          !p.contract.toUpperCase().includes('NTC') &&
          (p.age >= 26 || p.isExpiring || p.salary >= 14_000_000)
      )
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, stance === 'Seller' ? 3 : 1);

    for (const p of candidates) {
      let reason = '리빌딩 픽 수집 매물';
      if (p.isExpiring) reason = '만료 예정 계약(exp) — 데드라인 매각 후보';
      else if (p.age >= 30) reason = '베테랑 즉시 전력감 (컨텐더 타겟)';
      else if (stance === 'Watcher') reason = '로스터 재편·샐러리 밸런싱 가능';

      entries.push({
        teamId: t.id,
        teamAbbr: t.abbr,
        teamColor: t.colors.primary,
        stance,
        player: p,
        reason,
      });
    }
  }

  return entries.sort((a, b) => b.player.ovr - a.player.ovr);
}

function shuffled<T>(arr: T[]): T[] {
  const c = [...arr];
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [c[i], c[j]] = [c[j], c[i]];
  }
  return c;
}

function isProtectedCore(p: Player): boolean {
  if (p.isTwoWay) return true;
  if (p.contract.toUpperCase().includes('NTC')) return true;
  if (p.ovr >= 90 && p.age <= 31) return true; // Keep franchise icons realistic
  return false;
}

/**
 * Attempts to construct one realistic, CBA-legal, mutually accepted 2-team AI trade
 * between a Buyer and a Seller (or two complementary teams).
 */
function findValidTwoTeamAiTrade(
  teams: Team[],
  userTeamId: string | null,
  cba: CBAConfig,
  date: string,
  seasonStartYear: number
): MultiTeamTradeProposal | null {
  const aiTeams = teams.filter((t) => t.id !== userTeamId);
  const buyers = shuffled(aiTeams.filter((t) => getTeamLiveStance(t, teams) === 'Buyer'));
  const sellers = shuffled(aiTeams.filter((t) => getTeamLiveStance(t, teams) !== 'Buyer'));

  const teamsMap = new Map(teams.map((t) => [t.id, t]));

  for (const seller of sellers.slice(0, 10)) {
    // Seller puts up an attractive veteran/starter (OVR 75..88, age 25+)
    const sellerTargets = seller.players
      .filter((p) => !isProtectedCore(p) && p.ovr >= 75 && p.ovr <= 88 && (p.age >= 25 || p.isExpiring))
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 4);

    if (sellerTargets.length === 0) continue;

    for (const buyer of buyers.slice(0, 10)) {
      if (buyer.id === seller.id) continue;
      const buyerPicks = getTradablePicks(buyer, seasonStartYear);
      const pickCombos = buildRealisticPickOptions(buyerPicks, buyer.gm.direction);

      for (const target of sellerTargets) {
        // Buyer looks for a matching salary player (lower OVR or younger prospect/expiring)
        const buyerMatches = buyer.players
          .filter(
            (bp) =>
              !isProtectedCore(bp) &&
              bp.ovr < target.ovr &&
              bp.salary >= target.salary * 0.65 &&
              bp.salary <= target.salary * 1.35
          )
          .sort((a, b) => Math.abs(a.salary - target.salary) - Math.abs(b.salary - target.salary))
          .slice(0, 3);

        for (const bp of buyerMatches) {
          for (const sweetPicks of pickCombos) {
            const proposal: MultiTeamTradeProposal = {
              teamIds: [buyer.id, seller.id],
              playerTransfers: [
                { playerId: target.id, fromTeamId: seller.id, toTeamId: buyer.id },
                { playerId: bp.id, fromTeamId: buyer.id, toTeamId: seller.id },
              ],
              pickTransfers: sweetPicks.map((opt) => ({
                ...opt.pick,
                fromTeamId: buyer.id,
                toTeamId: seller.id,
                protection: opt.isSwap ? undefined : opt.protection,
                isSwap: opt.isSwap || undefined,
              })),
            };

            const cbaRes = validateMultiTeamTradeCBA(teamsMap, proposal, cba, date, seasonStartYear);
            if (!cbaRes.valid) continue;

            const aiRes = evaluateMultiTeamTradeAI(teamsMap, proposal, userTeamId, teams, date, seasonStartYear, 'realistic', cba);
            if (aiRes.allAccepted) {
              return proposal;
            }
          }
        }
      }
    }
  }

  return null;
}

/**
 * Attempts to construct a realistic 3-team AI blockbuster trade:
 * - Buyer gets Seller's veteran starter
 * - Seller gets Buyer's draft pick(s) + 3rd Team's young/smaller contract
 * - 3rd Team (Facilitator) takes Buyer's matching salary player + pick compensation from Buyer
 */
function findValidThreeTeamAiTrade(
  teams: Team[],
  userTeamId: string | null,
  cba: CBAConfig,
  date: string,
  seasonStartYear: number
): MultiTeamTradeProposal | null {
  const aiTeams = teams.filter((t) => t.id !== userTeamId);
  const buyers = shuffled(aiTeams.filter((t) => getTeamLiveStance(t, teams) === 'Buyer'));
  const sellers = shuffled(aiTeams.filter((t) => getTeamLiveStance(t, teams) === 'Seller'));
  const facilitators = shuffled(
    aiTeams.filter((t) => t.payroll < cba.luxuryTax) // Non-tax / cap-friendly 3rd teams
  );

  const teamsMap = new Map(teams.map((t) => [t.id, t]));

  for (const seller of sellers.slice(0, 6)) {
    const sellerStars = seller.players
      .filter((p) => !isProtectedCore(p) && p.ovr >= 77 && p.ovr <= 88 && p.salary >= 10_000_000)
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 3);

    for (const buyer of buyers.slice(0, 6)) {
      if (buyer.id === seller.id) continue;
      const buyerPicks = getTradablePicks(buyer, seasonStartYear);
      const buyer1R = buyerPicks.filter((pk) => pk.round === '1R');
      const buyer2R = buyerPicks.filter((pk) => pk.round === '2R');
      if (buyer1R.length === 0 && buyer2R.length < 2) continue;

      for (const third of facilitators.slice(0, 6)) {
        if (third.id === buyer.id || third.id === seller.id) continue;

        for (const target of sellerStars) {
          const buyerOutgoing = buyer.players.find(
            (bp) =>
              !isProtectedCore(bp) &&
              bp.ovr < target.ovr &&
              bp.salary >= target.salary * 0.72 &&
              bp.salary <= target.salary * 1.2
          );
          if (!buyerOutgoing) continue;

          const thirdOutgoing = third.players.find(
            (tp) =>
              !isProtectedCore(tp) &&
              tp.salary >= buyerOutgoing.salary * 0.5 &&
              tp.salary <= target.salary * 1.1 &&
              tp.ovr <= buyerOutgoing.ovr + 2
          );
          if (!thirdOutgoing) continue;

          const picksForSeller = buyer1R[0] ? [buyer1R[0]] : buyer2R[0] ? [buyer2R[0]] : [];
          const pickForThird = buyer2R.find((pk) => !picksForSeller.some((s) => s.year === pk.year && s.round === pk.round));

          const pickTransfers = [
            ...picksForSeller.map((pk) => ({ ...pk, fromTeamId: buyer.id, toTeamId: seller.id })),
            ...(pickForThird ? [{ ...pickForThird, fromTeamId: buyer.id, toTeamId: third.id }] : []),
          ];

          const proposal: MultiTeamTradeProposal = {
            teamIds: [buyer.id, seller.id, third.id],
            playerTransfers: [
              { playerId: target.id, fromTeamId: seller.id, toTeamId: buyer.id },
              { playerId: buyerOutgoing.id, fromTeamId: buyer.id, toTeamId: third.id },
              { playerId: thirdOutgoing.id, fromTeamId: third.id, toTeamId: seller.id },
            ],
            pickTransfers,
          };

          const cbaRes = validateMultiTeamTradeCBA(teamsMap, proposal, cba, date, seasonStartYear);
          if (!cbaRes.valid) continue;

          const aiRes = evaluateMultiTeamTradeAI(teamsMap, proposal, userTeamId, teams, date, seasonStartYear);
          if (aiRes.allAccepted) {
            return proposal;
          }
        }
      }
    }
  }

  return null;
}

function buildBreakingNewsEmail(record: LeagueTradeRecord): InboxMessage {
  const bodyLines = record.summary.map((s) => {
    const items = [...s.receivedPlayers, ...s.receivedPicks];
    return `▶ ${s.teamId} 영입:\n  • ${items.length > 0 ? items.join('\n  • ') : '없음'}`;
  });

  return {
    id: `msg-aitrade-${record.id}`,
    date: record.date,
    category: 'media',
    senderName: 'NBA 트레이드 와이어 (Breaking News)',
    senderRole: 'League Insider',
    subject: record.isMultiTeam
      ? `[리그 속보 · 3팀 빅딜] ${record.headline}`
      : `[리그 속보 · 트레이드] ${record.headline}`,
    body:
      `방금 전 리그 공식 트레이드 콜이 완료되었습니다.\n\n` +
      `${bodyLines.join('\n\n')}\n\n` +
      `※ 모든 연봉 매칭 및 2026-27 NBA CBA 규정을 통과한 공식 거래입니다. [트레이드] 탭의 히스토리에서 전체 거래 내역을 확인할 수 있습니다.`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'trade',
    quickLinkLabel: '리그 트레이드 히스토리 보기',
  };
}

/**
 * Simulates organic AI-to-AI trades during a calendar advancement window [prevDate, nextDate].
 * Respects §58 & §84 frequency curve: quiet in Oct-Nov, active in Jan, frenzy on Trade Deadline week/day.
 */
export function simulateAiTradesForWindow(
  teams: Team[],
  userTeamId: string | null,
  cba: CBAConfig,
  prevDate: string,
  nextDate: string,
  season: string,
  seasonStartYear: number,
  existingSeasonTradeCount: number
): {
  teams: Team[];
  trades: LeagueTradeRecord[];
  logs: ActivityLog[];
  inboxMessages: InboxMessage[];
} {
  const deadline = getTradeDeadlineDate(seasonStartYear);
  const seasonOpen = `${seasonStartYear}-10-20`;

  // Only fire autonomous AI trades between regular season opener and trade deadline
  if (nextDate < seasonOpen || prevDate >= deadline) {
    return { teams, trades: [], logs: [], inboxMessages: [] };
  }

  const effectiveEnd = nextDate > deadline ? deadline : nextDate;
  const effectiveStart = prevDate < seasonOpen ? seasonOpen : prevDate;
  const daysElapsed = Math.max(
    1,
    Math.round(
      (new Date(effectiveEnd + 'T12:00:00Z').getTime() - new Date(effectiveStart + 'T12:00:00Z').getTime()) /
        86_400_000
    )
  );

  // Soft cap on total AI trades per season (~12-16 realistic deals)
  const maxRemaining = Math.max(0, 15 - existingSeasonTradeCount);
  if (maxRemaining === 0) {
    return { teams, trades: [], logs: [], inboxMessages: [] };
  }

  const daysLeft = getDaysUntilDeadline(effectiveEnd, seasonStartYear);
  const crossesDeadlineDay = prevDate < deadline && nextDate >= deadline;

  // Daily base probability per §58 calendar
  let dailyProb = 0.025; // Oct-Nov: quiet
  if (effectiveEnd >= `${seasonStartYear + 1}-01-28`) {
    dailyProb = 0.34; // Deadline week (D-7..D-0)
  } else if (effectiveEnd >= `${seasonStartYear + 1}-01-01`) {
    dailyProb = 0.14; // January
  } else if (effectiveEnd >= `${seasonStartYear}-12-15`) {
    dailyProb = 0.09; // Post-Dec 15 restriction lift
  }

  let targetTrades = 0;
  for (let d = 0; d < Math.min(daysElapsed, 35); d++) {
    if (Math.random() < dailyProb) targetTrades++;
  }
  if (crossesDeadlineDay) {
    targetTrades = Math.max(targetTrades, 2); // Guarantee deadline-day action!
  }
  targetTrades = Math.min(targetTrades, maxRemaining, 4);

  if (targetTrades === 0) {
    return { teams, trades: [], logs: [], inboxMessages: [] };
  }

  let workingTeams = teams;
  const trades: LeagueTradeRecord[] = [];
  const logs: ActivityLog[] = [];
  const inboxMessages: InboxMessage[] = [];

  for (let i = 0; i < targetTrades; i++) {
    const preferThreeTeam = (daysLeft <= 14 || crossesDeadlineDay) && Math.random() < 0.35;
    let proposal: MultiTeamTradeProposal | null = null;

    if (preferThreeTeam) {
      proposal = findValidThreeTeamAiTrade(workingTeams, userTeamId, cba, effectiveEnd, seasonStartYear);
    }
    if (!proposal) {
      proposal = findValidTwoTeamAiTrade(workingTeams, userTeamId, cba, effectiveEnd, seasonStartYear);
    }
    if (!proposal) break;

    const applied = applyMultiTeamTrade(workingTeams, proposal, effectiveEnd, season, true, cba);
    workingTeams = applied.teams;
    trades.push(applied.record);
    logs.push({
      id: `log-aitrade-${applied.record.id}`,
      date: effectiveEnd,
      type: 'trade',
      message: `[AI 자율 트레이드] ${applied.record.headline}`,
    });
    inboxMessages.push(buildBreakingNewsEmail(applied.record));
  }

  return { teams: workingTeams, trades, logs, inboxMessages };
}

/**
 * Formats an IncomingTradeOffer into an interactive InboxMessage requiring user decision.
 */
export function buildIncomingOfferInboxMessage(
  offer: IncomingTradeOffer,
  teams: Team[],
  userTeamId: string
): InboxMessage {
  const teamsMap = new Map(teams.map((t) => [t.id, t]));
  const userTeam = teamsMap.get(userTeamId);
  const aiTeam = teamsMap.get(offer.proposingTeamId);

  const userOutPlayers = offer.proposal.playerTransfers
    .filter((tr) => tr.fromTeamId === userTeamId)
    .map((tr) => userTeam?.players.find((p) => p.id === tr.playerId))
    .filter((p): p is Player => Boolean(p));

  const aiOutPlayers = offer.proposal.playerTransfers
    .filter((tr) => tr.fromTeamId === offer.proposingTeamId)
    .map((tr) => aiTeam?.players.find((p) => p.id === tr.playerId))
    .filter((p): p is Player => Boolean(p));

  const userOutPicks = offer.proposal.pickTransfers.filter((pk) => pk.fromTeamId === userTeamId);
  const aiOutPicks = offer.proposal.pickTransfers.filter((pk) => pk.fromTeamId === offer.proposingTeamId);

  const userGiveLines = [
    ...userOutPlayers.map((p) => `${p.name} (${p.pos}, OVR ${p.ovr}, ${formatMillions(p.salary)})`),
    ...userOutPicks.map((pk) => formatPickTransferLabel(pk)),
  ];
  const userGetLines = [
    ...aiOutPlayers.map((p) => `${p.name} (${p.pos}, OVR ${p.ovr}, ${formatMillions(p.salary)})`),
    ...aiOutPicks.map((pk) => formatPickTransferLabel(pk)),
  ];

  const headTarget = userOutPlayers[0]?.name ?? '트레이드 패키지';

  return {
    id: offer.inboxMessageId,
    date: offer.date,
    category: 'scouting',
    senderName: `GM ${offer.proposingGmName} (${offer.proposingTeamAbbr})`,
    senderRole: `${aiTeam?.name ?? offer.proposingTeamAbbr} General Manager`,
    subject: `[트레이드 오퍼] ${offer.proposingTeamAbbr}, ${headTarget} 영입 공식 제안`,
    body:
      `안녕하세요, ${aiTeam?.name ?? offer.proposingTeamAbbr} 단장 ${offer.proposingGmName}입니다.\n` +
      `(${offer.reason})\n\n` +
      `▶ 귀 구단 송출 요청:\n  • ${userGiveLines.join('\n  • ')}\n\n` +
      `▶ 당 구단 제시 패키지:\n  • ${userGetLines.join('\n  • ')}\n\n` +
      `※ 본 제안은 2026-27 NBA CBA 규정을 모두 충족하며, ${offer.expiresDate}까지 유효합니다. 아래에서 바로 수락·거절하거나 [역제안 수정] 버튼으로 트레이드 머신에서 조건을 조율해 보세요.`,
    read: false,
    requiresAction: true,
    targetPlayerId: userOutPlayers[0]?.id,
    tradeOffer: offer,
  };
}

/**
 * Generates up to `maxOffers` realistic, strictly CBA-legal, mutually competitive incoming trade offers
 * from AI GMs targeting the user's team (either a specific shopped player, the user's Trade Block, or deadline targets).
 */
export function generateIncomingOffersForUser(params: {
  teams: Team[];
  userTeamId: string;
  userTradeBlockIds: string[];
  cba: CBAConfig;
  currentDate: string;
  seasonStartYear: number;
  focusPlayerId?: string;
  excludeTeamIds?: Set<string>;
  maxOffers?: number;
}): { offers: IncomingTradeOffer[]; messages: InboxMessage[] } {
  const {
    teams,
    userTeamId,
    userTradeBlockIds,
    cba,
    currentDate,
    seasonStartYear,
    focusPlayerId,
    excludeTeamIds = new Set<string>(),
    maxOffers = 1,
  } = params;

  const deadline = getTradeDeadlineDate(seasonStartYear);
  const offseasonOpen = `${seasonStartYear + 1}-06-25`;
  if (currentDate > deadline && currentDate < offseasonOpen) {
    return { offers: [], messages: [] };
  }

  const teamsMap = new Map(teams.map((t) => [t.id, t]));
  const userTeam = teamsMap.get(userTeamId);
  if (!userTeam) return { offers: [], messages: [] };

  const userStance = getTeamLiveStance(userTeam, teams);
  const daysLeft = getDaysUntilDeadline(currentDate, seasonStartYear);

  // Pick candidate user players AI teams want to inquire about
  let targetPlayers: Player[] = [];
  let isFromBlock = false;
  if (focusPlayerId) {
    const focused = userTeam.players.find((p) => p.id === focusPlayerId && !p.isTwoWay);
    if (focused) {
      targetPlayers = [focused];
      isFromBlock = true;
    }
  } else {
    const blockPlayers = userTeam.players.filter(
      (p) => !p.isTwoWay && userTradeBlockIds.includes(p.id)
    );
    if (blockPlayers.length > 0) {
      targetPlayers = shuffled(blockPlayers).slice(0, 3);
      isFromBlock = true;
    } else {
      // Unprompted AI inquiry targets: rotation veterans, expiring contracts, or solid starters (protect untouchables & NTC)
      const organic = userTeam.players
        .filter(
          (p) =>
            !p.isTwoWay &&
            !p.contract.toUpperCase().includes('NTC') &&
            !(p.ovr >= 91 && p.age <= 29) &&
            p.ovr >= 75
        )
        .sort((a, b) => Number(b.isExpiring) - Number(a.isExpiring) || b.ovr - a.ovr);
      targetPlayers = shuffled(organic.slice(0, 6)).slice(0, 3);
    }
  }

  if (targetPlayers.length === 0) return { offers: [], messages: [] };

  const usedAiTeamIds = new Set<string>(excludeTeamIds);
  const offers: IncomingTradeOffer[] = [];
  const messages: InboxMessage[] = [];

  // Prioritize Buyers first, then Watchers, then Sellers
  const aiCandidates = shuffled(teams.filter((t) => t.id !== userTeamId && !usedAiTeamIds.has(t.id))).sort(
    (a, b) => {
      const rank = (t: Team) => {
        const st = getTeamLiveStance(t, teams);
        return st === 'Buyer' ? 0 : st === 'Watcher' ? 1 : 2;
      };
      return rank(a) - rank(b);
    }
  );

  for (const target of targetPlayers) {
    if (offers.length >= maxOffers) break;
    const targetValForUser = playerTradeValue(target, userTeam.gm.direction, userStance);

    for (const aiTeam of aiCandidates) {
      if (offers.length >= maxOffers) break;
      if (usedAiTeamIds.has(aiTeam.id)) continue;

      const aiPicks = getTradablePicks(aiTeam, seasonStartYear);
      const ai1R = aiPicks.filter((pk) => pk.round === '1R');
      const ai2R = aiPicks.filter((pk) => pk.round === '2R');

      const aiPool = aiTeam.players
        .filter((p) => !isProtectedCore(p) && p.id !== target.id)
        .sort((a, b) => Math.abs(a.salary - target.salary) - Math.abs(b.salary - target.salary));

      const candidatePackages: {
        aiPlayers: Player[];
        aiPicks: PickDraftOption[];
      }[] = [];

      // 1) Cap-space OR TPE absorption package (pick-only offer if AI team has room or eligible TPE)
      const capRoom = Math.max(0, cba.salaryCap - aiTeam.payroll);
      const aiTpe = findBestTpeForAbsorption({
        team: aiTeam,
        incomingSalary: target.salary,
        outgoingSalary: 0,
        cba,
        currentDate,
        currentSeasonStartYear: seasonStartYear,
      });
      if (capRoom >= target.salary || Boolean(aiTpe)) {
        if (ai2R[0]) candidatePackages.push({ aiPlayers: [], aiPicks: [{ pick: ai2R[0] }] });
        if (ai1R[0]) {
          candidatePackages.push({ aiPlayers: [], aiPicks: [{ pick: ai1R[0], isSwap: true }] });
          candidatePackages.push({ aiPlayers: [], aiPicks: [{ pick: ai1R[0], protection: 'top10' }] });
          candidatePackages.push({ aiPlayers: [], aiPicks: [{ pick: ai1R[0], protection: 'top4' }] });
          candidatePackages.push({ aiPlayers: [], aiPicks: [{ pick: ai1R[0], protection: 'unprotected' }] });
        }
      }

      // 2) Single matching player + realistic protected/swap 1R / 2R pick combos
      const singleMatches = aiPool
        .filter((p) => p.salary >= target.salary * 0.52 && p.salary <= target.salary * 1.45)
        .slice(0, 5);
      const pickCombos = buildRealisticPickOptions(aiPicks, aiTeam.gm.direction);

      for (const mp of singleMatches) {
        for (const pc of pickCombos) {
          candidatePackages.push({ aiPlayers: [mp], aiPicks: pc });
        }
      }

      // 3) 2-for-1 salary aggregation package (only if AI team is below 2nd Apron and target salary >= $15M)
      if (aiTeam.payroll < cba.secondApron && target.salary >= 15_000_000) {
        const midContracts = aiPool
          .filter((p) => p.salary >= target.salary * 0.22 && p.salary <= target.salary * 0.72)
          .slice(0, 5);
        for (let i = 0; i < midContracts.length; i++) {
          for (let j = i + 1; j < midContracts.length; j++) {
            const sum = midContracts[i].salary + midContracts[j].salary;
            if (sum >= target.salary * 0.78 && sum <= target.salary * 1.25) {
              candidatePackages.push({ aiPlayers: [midContracts[i], midContracts[j]], aiPicks: [] });
              if (ai1R[0]) {
                candidatePackages.push({
                  aiPlayers: [midContracts[i], midContracts[j]],
                  aiPicks: [{ pick: ai1R[0], protection: 'top10' }],
                });
                candidatePackages.push({
                  aiPlayers: [midContracts[i], midContracts[j]],
                  aiPicks: [{ pick: ai1R[0], protection: 'unprotected' }],
                });
              }
            }
          }
        }
      }

      let bestProposal: MultiTeamTradeProposal | null = null;
      let bestUserRatio = 0;

      for (const pkg of candidatePackages) {
        const pickTransfers: TradePickTransfer[] = pkg.aiPicks.map((opt) => ({
          ...opt.pick,
          fromTeamId: aiTeam.id,
          toTeamId: userTeamId,
          protection: opt.isSwap ? undefined : opt.protection,
          isSwap: opt.isSwap || undefined,
        }));
        const proposal: MultiTeamTradeProposal = {
          teamIds: [userTeamId, aiTeam.id],
          playerTransfers: [
            { playerId: target.id, fromTeamId: userTeamId, toTeamId: aiTeam.id },
            ...pkg.aiPlayers.map((p) => ({ playerId: p.id, fromTeamId: aiTeam.id, toTeamId: userTeamId })),
          ],
          pickTransfers,
        };

        const cbaRes = validateMultiTeamTradeCBA(teamsMap, proposal, cba, currentDate, seasonStartYear);
        if (!cbaRes.valid) continue;

        const aiEval = evaluateMultiTeamTradeAI(teamsMap, proposal, userTeamId, teams, currentDate, seasonStartYear, 'realistic', cba);
        if (!aiEval.allAccepted) continue;

        const userValReceived =
          pkg.aiPlayers.reduce((sum, p) => sum + playerTradeValue(p, userTeam.gm.direction, userStance), 0) +
          pickTransfers.reduce(
            (sum, pk) =>
              sum +
              pickTradeValue(pk, userTeam.gm.direction, userStance, seasonStartYear, {
                senderTeam: aiTeam,
                receiverTeam: userTeam,
              }),
            0
          );
        const userRatio = targetValForUser > 0 ? userValReceived / targetValForUser : 1;

        // Filter out insulting lowball offers; pick the most competitive offer AI is still willing to make
        if (userRatio >= 0.8 && userRatio > bestUserRatio) {
          bestUserRatio = userRatio;
          bestProposal = proposal;
        }
      }

      if (bestProposal) {
        const idSuffix = `${currentDate}-${aiTeam.id}-${Date.now()}-${offers.length}`;
        const rawExp = addDaysIso(currentDate, 7);
        const expiresDate = currentDate <= deadline && rawExp > deadline ? deadline : rawExp;

        const reason = isFromBlock
          ? `트레이드 블록에 등록된 ${target.name} 선수 영입 공식 오퍼`
          : daysLeft >= 0 && daysLeft <= 10
            ? `트레이드 데드라인(D-${daysLeft}) 전력 보강 긴급 제안`
            : `${aiTeam.gm.direction} 기조에 따른 로스터 보강 제안`;

        const offer: IncomingTradeOffer = {
          id: `offer-${idSuffix}`,
          inboxMessageId: `msg-offer-${idSuffix}`,
          proposingTeamId: aiTeam.id,
          proposingTeamAbbr: aiTeam.abbr,
          proposingGmName: aiTeam.gm.name,
          date: currentDate,
          expiresDate,
          reason,
          proposal: bestProposal,
          status: 'pending',
        };

        offers.push(offer);
        messages.push(buildIncomingOfferInboxMessage(offer, teams, userTeamId));
        usedAiTeamIds.add(aiTeam.id);
      }
    }
  }

  return { offers, messages };
}

/**
 * Periodically triggers organic AI incoming trade offers to the user during calendar simulation.
 */
export function maybeGeneratePeriodicIncomingOffer(params: {
  teams: Team[];
  userTeamId: string | null;
  userTradeBlockIds: string[];
  cba: CBAConfig;
  prevDate: string;
  nextDate: string;
  seasonStartYear: number;
  existingPendingOffers: IncomingTradeOffer[];
}): { offers: IncomingTradeOffer[]; messages: InboxMessage[] } {
  const {
    teams,
    userTeamId,
    userTradeBlockIds,
    cba,
    prevDate,
    nextDate,
    seasonStartYear,
    existingPendingOffers,
  } = params;

  if (!userTeamId) return { offers: [], messages: [] };
  if (existingPendingOffers.length >= 3) return { offers: [], messages: [] };

  const deadline = getTradeDeadlineDate(seasonStartYear);
  const seasonOpen = `${seasonStartYear}-10-20`;
  if (nextDate < seasonOpen || prevDate >= deadline) {
    return { offers: [], messages: [] };
  }

  const effectiveEnd = nextDate > deadline ? deadline : nextDate;
  const effectiveStart = prevDate < seasonOpen ? seasonOpen : prevDate;
  const daysElapsed = Math.max(
    1,
    Math.round(
      (new Date(effectiveEnd + 'T12:00:00Z').getTime() - new Date(effectiveStart + 'T12:00:00Z').getTime()) /
        86_400_000
    )
  );

  const daysLeft = getDaysUntilDeadline(effectiveEnd, seasonStartYear);
  const hasBlock = userTradeBlockIds.length > 0;

  let dailyProb = hasBlock ? 0.14 : 0.03;
  if (daysLeft >= 0 && daysLeft <= 7) {
    dailyProb = hasBlock ? 0.36 : 0.18;
  } else if (daysLeft > 7 && daysLeft <= 21) {
    dailyProb = hasBlock ? 0.22 : 0.08;
  }

  let triggered = false;
  for (let d = 0; d < Math.min(daysElapsed, 20); d++) {
    if (Math.random() < dailyProb) {
      triggered = true;
      break;
    }
  }
  if (!triggered) return { offers: [], messages: [] };

  const excludeTeamIds = new Set(existingPendingOffers.map((o) => o.proposingTeamId));
  return generateIncomingOffersForUser({
    teams,
    userTeamId,
    userTradeBlockIds,
    cba,
    currentDate: effectiveEnd,
    seasonStartYear,
    excludeTeamIds,
    maxOffers: 1,
  });
}

// ============================================================================
// Phase 26 · AI 단장 픽 보호/스왑 역제안(Counter-Offer) 협상 엔진
// ============================================================================

export interface AiCounterOfferResult {
  found: boolean;
  reason?: string;
  counterProposal?: MultiTeamTradeProposal;
  addedPicks: TradePickTransfer[];
  targetTeamAbbr?: string;
  gmName?: string;
  gmQuote: string;
  summary: string;
}

/**
 * 사용자가 트레이드 머신에서 제시한 2팀/3팀 딜을 AI 단장이 거절했을 때,
 * 가치 차이를 정확히 메울 수 있는 최소한의 [2R / 1R 픽 스왑 / 로터리·Top-10·Top-4 보호 1R / 비보호 1R]
 * 카운터 오퍼를 CBA 합법성(스테피언 룰 포함) 검증과 함께 즉시 산출한다.
 */
export function generateAiCounterOfferForProposal(params: {
  teams: Team[];
  userTeamId: string;
  proposal: MultiTeamTradeProposal;
  cba: CBAConfig;
  currentDate: string;
  seasonStartYear: number;
  tradeDifficulty?: TradeDifficulty;
  enforceSecondApron?: boolean;
}): AiCounterOfferResult {
  const {
    teams,
    userTeamId,
    proposal,
    cba,
    currentDate,
    seasonStartYear,
    tradeDifficulty = 'realistic',
    enforceSecondApron = true,
  } = params;

  const teamsMap = new Map(teams.map((t) => [t.id, t]));
  const userTeam = teamsMap.get(userTeamId);
  if (!userTeam) {
    return { found: false, addedPicks: [], gmQuote: '', summary: '', reason: '사용자 구단 정보를 찾을 수 없습니다.' };
  }

  const baseCba = validateMultiTeamTradeCBA(teamsMap, proposal, cba, currentDate, seasonStartYear, {
    enforceSecondApron,
  });
  if (!baseCba.valid) {
    return {
      found: false,
      addedPicks: [],
      gmQuote: '',
      summary: '',
      reason: '먼저 기본 트레이드 제안의 NBA CBA 규정(연봉 매칭·로스터·락)을 충족해야 AI 역제안을 받을 수 있습니다.',
    };
  }

  const baseEval = evaluateMultiTeamTradeAI(
    teamsMap,
    proposal,
    userTeamId,
    teams,
    currentDate,
    seasonStartYear,
    tradeDifficulty,
    cba
  );
  if (baseEval.allAccepted) {
    return {
      found: true,
      counterProposal: proposal,
      addedPicks: [],
      gmQuote: '현재 제안 조건 그대로 즉시 합의 가능합니다!',
      summary: '추가 자산 불필요 (이미 승인 가능)',
    };
  }

  const rejectingEvals = baseEval.evaluations.filter((e) => !e.accepted);
  const primaryReject = rejectingEvals[0];
  if (!primaryReject) {
    return { found: false, addedPicks: [], gmQuote: '', summary: '', reason: '역제안 대상 AI 구단이 없습니다.' };
  }

  // 이미 제안서에 올라간 사용자 픽은 제외
  const usedPickKeys = new Set(
    proposal.pickTransfers
      .filter((pk) => pk.fromTeamId === userTeamId)
      .map((pk) => `${pk.year}-${pk.round}`)
  );
  const availUserPicks = getTradablePicks(userTeam, seasonStartYear).filter(
    (pk) => !usedPickKeys.has(`${pk.year}-${pk.round}`)
  );
  const avail1R = availUserPicks.filter((pk) => pk.round === '1R');
  const avail2R = availUserPicks.filter((pk) => pk.round === '2R');

  const toTeamId = primaryReject.teamId;
  const secondReject = rejectingEvals[1];

  // 비용이 낮은 순서(가장 사용자에게 유리한 최소 요구치)부터 1R 보호·스왑 조합을 생성
  const candidateAdds: TradePickTransfer[][] = [];
  const mkPick = (
    pk: TradePickItem,
    destId: string,
    opts?: { protection?: PickProtectionType; isSwap?: boolean }
  ): TradePickTransfer => ({
    ...pk,
    fromTeamId: userTeamId,
    toTeamId: destId,
    protection: opts?.isSwap ? undefined : opts?.protection,
    isSwap: opts?.isSwap || undefined,
  });

  if (avail2R[0]) candidateAdds.push([mkPick(avail2R[0], toTeamId)]);
  if (avail2R[0] && avail2R[1]) candidateAdds.push([mkPick(avail2R[0], toTeamId), mkPick(avail2R[1], toTeamId)]);

  for (const r1 of avail1R.slice(0, 3)) {
    candidateAdds.push([mkPick(r1, toTeamId, { isSwap: true })]);
    candidateAdds.push([mkPick(r1, toTeamId, { protection: 'lottery' })]);
    candidateAdds.push([mkPick(r1, toTeamId, { protection: 'top10' })]);
    candidateAdds.push([mkPick(r1, toTeamId, { protection: 'top4' })]);
    candidateAdds.push([mkPick(r1, toTeamId, { protection: 'unprotected' })]);
  }
  if (avail1R[0] && avail2R[0]) {
    candidateAdds.push([mkPick(avail1R[0], toTeamId, { protection: 'top10' }), mkPick(avail2R[0], toTeamId)]);
    candidateAdds.push([mkPick(avail1R[0], toTeamId, { protection: 'top4' }), mkPick(avail2R[0], toTeamId)]);
    candidateAdds.push([mkPick(avail1R[0], toTeamId, { protection: 'unprotected' }), mkPick(avail2R[0], toTeamId)]);
  }
  if (avail1R[0] && avail1R[1]) {
    // 1R 보호 + 차년도 스왑 조합 (스테피언 룰 완전 합법!)
    candidateAdds.push([
      mkPick(avail1R[0], toTeamId, { protection: 'top10' }),
      mkPick(avail1R[1], toTeamId, { isSwap: true }),
    ]);
    candidateAdds.push([
      mkPick(avail1R[0], toTeamId, { protection: 'top4' }),
      mkPick(avail1R[1], toTeamId, { isSwap: true }),
    ]);
    candidateAdds.push([
      mkPick(avail1R[0], toTeamId, { protection: 'unprotected' }),
      mkPick(avail1R[1], toTeamId, { isSwap: true }),
    ]);
  }
  if (avail1R[0] && avail1R[2]) {
    candidateAdds.push([
      mkPick(avail1R[0], toTeamId, { protection: 'top4' }),
      mkPick(avail1R[2], toTeamId, { protection: 'top10' }),
    ]);
    candidateAdds.push([
      mkPick(avail1R[0], toTeamId, { protection: 'unprotected' }),
      mkPick(avail1R[2], toTeamId, { protection: 'unprotected' }),
    ]);
  }

  // 3팀 트레이드에서 두 AI 팀 모두 거절한 경우, 2번째 거절 팀에도 2R/스왑 분배 시도
  if (secondReject && avail2R[0]) {
    if (avail1R[0]) {
      candidateAdds.push([
        mkPick(avail1R[0], toTeamId, { protection: 'top10' }),
        mkPick(avail2R[0], secondReject.teamId),
      ]);
      candidateAdds.push([
        mkPick(avail1R[0], toTeamId, { protection: 'top4' }),
        mkPick(avail2R[0], secondReject.teamId),
      ]);
      candidateAdds.push([
        mkPick(avail1R[0], toTeamId, { isSwap: true }),
        mkPick(avail2R[0], secondReject.teamId),
      ]);
    }
    if (avail2R[1]) {
      candidateAdds.push([mkPick(avail2R[0], toTeamId), mkPick(avail2R[1], secondReject.teamId)]);
    }
  }

  for (const adds of candidateAdds) {
    const nextProposal: MultiTeamTradeProposal = {
      teamIds: proposal.teamIds,
      playerTransfers: proposal.playerTransfers,
      pickTransfers: [...proposal.pickTransfers, ...adds],
    };
    const cbaOk = validateMultiTeamTradeCBA(teamsMap, nextProposal, cba, currentDate, seasonStartYear, {
      enforceSecondApron,
    });
    if (!cbaOk.valid) continue;

    const evalRes = evaluateMultiTeamTradeAI(
      teamsMap,
      nextProposal,
      userTeamId,
      teams,
      currentDate,
      seasonStartYear,
      tradeDifficulty,
      cba
    );
    if (evalRes.allAccepted) {
      const addedLabels = adds.map((pk) => `${formatPickTransferLabel(pk)} → ${pk.toTeamId}`).join(' + ');
      return {
        found: true,
        counterProposal: nextProposal,
        addedPicks: adds,
        targetTeamAbbr: primaryReject.teamAbbr,
        gmName: primaryReject.gmName,
        gmQuote: `GM ${primaryReject.gmName} (${primaryReject.teamAbbr}): "가치 차이를 좁히기 위해 [${addedLabels}] 조건만 보태 주시면 즉시 악수하겠습니다."`,
        summary: `역제안 추가 자산: ${addedLabels}`,
      };
    }
  }

  return {
    found: false,
    addedPicks: [],
    targetTeamAbbr: primaryReject.teamAbbr,
    gmName: primaryReject.gmName,
    gmQuote: `GM ${primaryReject.gmName} (${primaryReject.teamAbbr}): "드래프트 픽 추가만으로는 간극이 큽니다. 젊은 유망주나 주전급 선수를 패키지에 포함해 주세요."`,
    summary: '픽 보호/스왑 추가만으로 간극 해소 불가',
    reason: '요구 가치 격차가 크거나 상대 프랜차이즈 언터처블 자산이어서 픽 추가만으로는 합의가 어렵습니다.',
  };
}

// ============================================================================
// Phase 26 · 다자간 트레이드 파인더 (2팀 / TPE 흡수 / 3팀 샐러리 중개 · 보호/스왑 자동 탐색)
// ============================================================================

export interface TradeFinderResult {
  id: string;
  modeTag: 'TPE 흡수' | '2팀 딜' | '3팀 다자간';
  hasProtectedOrSwap: boolean;
  tpeUsedLabel?: string;
  headline: string;
  aiSummary: string;
  proposal: MultiTeamTradeProposal;
  userOutLabels: string[];
  userInLabels: string[];
  thirdTeamNote?: string;
  costScore: number; // 낮을수록 사용자에게 효율적인 패키지
}

/**
 * 타겟 선수 영입('acquire') 또는 내 선수 매각('shop')에 대해
 * 2팀 딜 · TPE 순수 흡수 딜 · 3팀 샐러리 중개 다자간 딜(보호 1R · 픽 스왑 포함)을
 * 모두 CBA 합법성 + AI 단장 승인 통과 기준으로 자동 탐색한다.
 */
export function findMultiTeamTradeProposals(params: {
  teams: Team[];
  userTeamId: string;
  mode: 'acquire' | 'shop';
  targetPlayerId: string;
  targetTeamId?: string;
  cba: CBAConfig;
  currentDate: string;
  seasonStartYear: number;
  tradeDifficulty?: TradeDifficulty;
  enforceSecondApron?: boolean;
  maxResults?: number;
}): TradeFinderResult[] {
  const {
    teams,
    userTeamId,
    mode,
    targetPlayerId,
    targetTeamId,
    cba,
    currentDate,
    seasonStartYear,
    tradeDifficulty = 'realistic',
    enforceSecondApron = true,
    maxResults = 6,
  } = params;

  const teamsMap = new Map(teams.map((t) => [t.id, t]));
  const userTeam = teamsMap.get(userTeamId);
  if (!userTeam) return [];

  const deadline = getTradeDeadlineDate(seasonStartYear);
  const offseasonOpen = `${seasonStartYear + 1}-06-25`;
  if (currentDate > deadline && currentDate < offseasonOpen) return [];

  const userStance = getTeamLiveStance(userTeam, teams);
  const userPicks = getTradablePicks(userTeam, seasonStartYear);
  const user1R = userPicks.filter((pk) => pk.round === '1R');
  const user2R = userPicks.filter((pk) => pk.round === '2R');
  const results: TradeFinderResult[] = [];
  const seenSignatures = new Set<string>();

  const tryAccept = (
    proposal: MultiTeamTradeProposal,
    modeTag: TradeFinderResult['modeTag'],
    thirdTeamNote?: string
  ) => {
    if (results.length >= maxResults * 2) return;
    const sig = [
      ...proposal.playerTransfers.map((p) => `${p.playerId}:${p.toTeamId}`).sort(),
      ...proposal.pickTransfers
        .map((pk) => `${pk.fromTeamId}-${pk.year}-${pk.round}-${pk.protection ?? ''}-${pk.isSwap ? 'S' : ''}:${pk.toTeamId}`)
        .sort(),
    ].join('|');
    if (seenSignatures.has(sig)) return;

    const cbaRes = validateMultiTeamTradeCBA(teamsMap, proposal, cba, currentDate, seasonStartYear, {
      enforceSecondApron,
    });
    if (!cbaRes.valid) return;

    const aiRes = evaluateMultiTeamTradeAI(
      teamsMap,
      proposal,
      userTeamId,
      teams,
      currentDate,
      seasonStartYear,
      tradeDifficulty,
      cba
    );
    if (!aiRes.allAccepted) return;

    seenSignatures.add(sig);

    const userOutPlayers = proposal.playerTransfers
      .filter((tr) => tr.fromTeamId === userTeamId)
      .map((tr) => userTeam.players.find((p) => p.id === tr.playerId))
      .filter((p): p is Player => Boolean(p));
    const userInPlayers = proposal.playerTransfers
      .filter((tr) => tr.toTeamId === userTeamId)
      .map((tr) => teamsMap.get(tr.fromTeamId)?.players.find((p) => p.id === tr.playerId))
      .filter((p): p is Player => Boolean(p));
    const userOutPicks = proposal.pickTransfers.filter((pk) => pk.fromTeamId === userTeamId);
    const userInPicks = proposal.pickTransfers.filter((pk) => pk.toTeamId === userTeamId);

    const userOutCost =
      userOutPlayers.reduce((s, p) => s + playerTradeValue(p, userTeam.gm.direction, userStance), 0) +
      userOutPicks.reduce((s, pk) => {
        const recv = teamsMap.get(pk.toTeamId);
        return (
          s +
          pickTradeValue(pk, userTeam.gm.direction, userStance, seasonStartYear, {
            senderTeam: userTeam,
            receiverTeam: recv,
          })
        );
      }, 0);
    const userInGain =
      userInPlayers.reduce((s, p) => s + playerTradeValue(p, userTeam.gm.direction, userStance), 0) +
      userInPicks.reduce((s, pk) => {
        const snd = teamsMap.get(pk.fromTeamId);
        return (
          s +
          pickTradeValue(pk, userTeam.gm.direction, userStance, seasonStartYear, {
            senderTeam: snd,
            receiverTeam: userTeam,
          })
        );
      }, 0);

    const userCba = cbaRes.perTeam[userTeamId];
    const hasProtectedOrSwap = proposal.pickTransfers.some(
      (pk) => Boolean(pk.isSwap) || (Boolean(pk.protection) && pk.protection !== 'unprotected')
    );
    const partnerAbbrs = proposal.teamIds.filter((id) => id !== userTeamId).map((id) => teamsMap.get(id)?.abbr ?? id);

    results.push({
      id: `finder-${results.length}-${Date.now()}-${sig.slice(0, 12)}`,
      modeTag: userCba?.usedTpeId ? 'TPE 흡수' : modeTag,
      hasProtectedOrSwap,
      tpeUsedLabel: userCba?.usedTpeLabel,
      headline:
        proposal.teamIds.length === 3
          ? `3팀 딜 (${userTeam.abbr} · ${partnerAbbrs.join(' · ')})`
          : `2팀 딜 (${userTeam.abbr} ↔ ${partnerAbbrs[0]})`,
      aiSummary: aiRes.evaluations.map((e) => `${e.teamAbbr} GM ${e.gmName} 승인 (${Math.round(e.ratio * 100)}%)`).join(' · '),
      proposal,
      userOutLabels: [
        ...userOutPlayers.map((p) => `${p.name} (${p.pos}·${p.ovr}·${formatMillions(p.salary)})`),
        ...userOutPicks.map((pk) => `${formatPickTransferLabel(pk)} → ${pk.toTeamId}`),
      ],
      userInLabels: [
        ...userInPlayers.map((p) => `${p.name} (${p.pos}·${p.ovr}·${formatMillions(p.salary)})`),
        ...userInPicks.map((pk) => `${formatPickTransferLabel(pk)} (from ${pk.fromTeamId})`),
      ],
      thirdTeamNote,
      costScore: mode === 'acquire' ? userOutCost : -userInGain,
    });
  };

  if (mode === 'acquire') {
    const sellerTeam =
      (targetTeamId ? teamsMap.get(targetTeamId) : undefined) ??
      teams.find((t) => t.id !== userTeamId && t.players.some((p) => p.id === targetPlayerId));
    const target = sellerTeam?.players.find((p) => p.id === targetPlayerId && !p.isTwoWay);
    if (!sellerTeam || !target) return [];

    // 1) TPE 또는 캡 스페이스 순수 흡수 딜 (선수 방출 없이 픽/스왑만으로 영입)
    const userTpe = findBestTpeForAbsorption({
      team: userTeam,
      incomingSalary: target.salary,
      outgoingSalary: 0,
      cba,
      currentDate,
      currentSeasonStartYear: seasonStartYear,
      enforceSecondApron,
    });
    const userCapSpace = Math.max(0, cba.salaryCap - userTeam.payroll);
    if (userTpe || userCapSpace >= target.salary) {
      const purePickOpts = buildRealisticPickOptions(userPicks, userTeam.gm.direction).filter((c) => c.length > 0);
      for (const pc of purePickOpts) {
        tryAccept(
          {
            teamIds: [userTeamId, sellerTeam.id],
            playerTransfers: [{ playerId: target.id, fromTeamId: sellerTeam.id, toTeamId: userTeamId }],
            pickTransfers: pc.map((opt) => ({
              ...opt.pick,
              fromTeamId: userTeamId,
              toTeamId: sellerTeam.id,
              protection: opt.isSwap ? undefined : opt.protection,
              isSwap: opt.isSwap || undefined,
            })),
          },
          userTpe ? 'TPE 흡수' : '2팀 딜'
        );
      }
    }

    // 2) 2팀 직접 매칭 + 보호 픽/스왑 딜
    const userMovable = userTeam.players
      .filter((p) => !p.isTwoWay && !p.contract.toUpperCase().includes('NTC') && !(p.ovr >= 92 && p.age <= 30))
      .sort((a, b) => Math.abs(a.salary - target.salary) - Math.abs(b.salary - target.salary));

    const directMatches = userMovable
      .filter((p) => p.salary >= target.salary * 0.5 && p.salary <= target.salary * 1.45)
      .slice(0, 6);
    const pickCombos = buildRealisticPickOptions(userPicks, userTeam.gm.direction);

    for (const up of directMatches) {
      for (const pc of pickCombos) {
        tryAccept(
          {
            teamIds: [userTeamId, sellerTeam.id],
            playerTransfers: [
              { playerId: target.id, fromTeamId: sellerTeam.id, toTeamId: userTeamId },
              { playerId: up.id, fromTeamId: userTeamId, toTeamId: sellerTeam.id },
            ],
            pickTransfers: pc.map((opt) => ({
              ...opt.pick,
              fromTeamId: userTeamId,
              toTeamId: sellerTeam.id,
              protection: opt.isSwap ? undefined : opt.protection,
              isSwap: opt.isSwap || undefined,
            })),
          },
          '2팀 딜'
        );
      }
    }

    // 3) 3팀 다자간 샐러리 중개 딜:
    //    - 사용자 → 제3팀(샐러리 중개 구단): 매칭 연봉 선수 + 2R/스왑 보상
    //    - 제3팀 → 셀러: 소규모/만기 계약 선수
    //    - 사용자 → 셀러: 보호 1R 또는 픽 스왑
    //    - 셀러 → 사용자: 타겟 선수
    const facilitators = teams
      .filter((t) => t.id !== userTeamId && t.id !== sellerTeam.id && t.payroll < cba.firstApron)
      .sort((a, b) => a.payroll - b.payroll)
      .slice(0, 8);

    const userDumpCandidates = userMovable
      .filter((p) => p.salary >= target.salary * 0.65 && p.salary <= target.salary * 1.45)
      .slice(0, 4);

    for (const third of facilitators) {
      if (results.filter((r) => r.modeTag === '3팀 다자간').length >= 3) break;
      for (const up of userDumpCandidates) {
        const thirdOut = third.players
          .filter(
            (tp) =>
              !isProtectedCore(tp) &&
              tp.salary >= up.salary * 0.45 &&
              tp.salary <= target.salary * 1.15 &&
              tp.ovr <= up.ovr + 3
          )
          .sort((a, b) => Math.abs(a.salary - up.salary * 0.8) - Math.abs(b.salary - up.salary * 0.8))[0];
        if (!thirdOut) continue;

        const thirdCompPick = user2R[0] ?? (user1R[1] ? user1R[1] : undefined);
        const sellerPickOptions: TradePickTransfer[][] = [];
        if (user1R[0]) {
          sellerPickOptions.push([
            { ...user1R[0], fromTeamId: userTeamId, toTeamId: sellerTeam.id, protection: 'top10' },
          ]);
          sellerPickOptions.push([
            { ...user1R[0], fromTeamId: userTeamId, toTeamId: sellerTeam.id, protection: 'top4' },
          ]);
          sellerPickOptions.push([
            { ...user1R[0], fromTeamId: userTeamId, toTeamId: sellerTeam.id, isSwap: true },
          ]);
        } else if (user2R[1]) {
          sellerPickOptions.push([{ ...user2R[1], fromTeamId: userTeamId, toTeamId: sellerTeam.id }]);
        }

        for (const sPicks of sellerPickOptions) {
          const usedYears = new Set(sPicks.map((p) => `${p.year}-${p.round}`));
          const compToThird: TradePickTransfer[] =
            thirdCompPick && !usedYears.has(`${thirdCompPick.year}-${thirdCompPick.round}`)
              ? [
                  {
                    ...thirdCompPick,
                    fromTeamId: userTeamId,
                    toTeamId: third.id,
                    isSwap: thirdCompPick.round === '1R' ? true : undefined,
                  },
                ]
              : [];
          tryAccept(
            {
              teamIds: [userTeamId, sellerTeam.id, third.id],
              playerTransfers: [
                { playerId: target.id, fromTeamId: sellerTeam.id, toTeamId: userTeamId },
                { playerId: up.id, fromTeamId: userTeamId, toTeamId: third.id },
                { playerId: thirdOut.id, fromTeamId: third.id, toTeamId: sellerTeam.id },
              ],
              pickTransfers: [...sPicks, ...compToThird],
            },
            '3팀 다자간',
            `${third.abbr}이 ${up.name} 연봉을 중개 흡수하고 ${thirdOut.name}을 ${sellerTeam.abbr}로 전달`
          );
        }
      }
    }
  } else {
    // mode === 'shop': 내 선수를 매각하는 2팀 / 3팀 패키지 탐색
    const shopPlayer = userTeam.players.find((p) => p.id === targetPlayerId && !p.isTwoWay);
    if (!shopPlayer) return [];

    const suitors = teams
      .filter((t) => t.id !== userTeamId)
      .sort((a, b) => {
        const ra = getTeamLiveStance(a, teams) === 'Buyer' ? 0 : 1;
        const rb = getTeamLiveStance(b, teams) === 'Buyer' ? 0 : 1;
        return ra - rb || b.teamOvr - a.teamOvr;
      })
      .slice(0, 14);

    for (const buyer of suitors) {
      const bPicks = getTradablePicks(buyer, seasonStartYear);
      const b1R = bPicks.filter((pk) => pk.round === '1R');
      const b2R = bPicks.filter((pk) => pk.round === '2R');

      // 1) Buyer TPE / Cap Space pure absorption
      const buyerTpe = findBestTpeForAbsorption({
        team: buyer,
        incomingSalary: shopPlayer.salary,
        outgoingSalary: 0,
        cba,
        currentDate,
        currentSeasonStartYear: seasonStartYear,
        enforceSecondApron,
      });
      if (buyerTpe || cba.salaryCap - buyer.payroll >= shopPlayer.salary) {
        const purePicks = buildRealisticPickOptions(bPicks, buyer.gm.direction).filter((c) => c.length > 0);
        for (const pc of purePicks) {
          tryAccept(
            {
              teamIds: [userTeamId, buyer.id],
              playerTransfers: [{ playerId: shopPlayer.id, fromTeamId: userTeamId, toTeamId: buyer.id }],
              pickTransfers: pc.map((opt) => ({
                ...opt.pick,
                fromTeamId: buyer.id,
                toTeamId: userTeamId,
                protection: opt.isSwap ? undefined : opt.protection,
                isSwap: opt.isSwap || undefined,
              })),
            },
            '2팀 딜'
          );
        }
      }

      // 2) Buyer matching player + protected/swap picks
      const bMatches = buyer.players
        .filter((p) => !isProtectedCore(p) && p.salary >= shopPlayer.salary * 0.55 && p.salary <= shopPlayer.salary * 1.35)
        .sort((a, b) => Math.abs(a.salary - shopPlayer.salary) - Math.abs(b.salary - shopPlayer.salary))
        .slice(0, 3);
      const bCombos = buildRealisticPickOptions(bPicks, buyer.gm.direction);
      for (const mp of bMatches) {
        for (const pc of bCombos) {
          tryAccept(
            {
              teamIds: [userTeamId, buyer.id],
              playerTransfers: [
                { playerId: shopPlayer.id, fromTeamId: userTeamId, toTeamId: buyer.id },
                { playerId: mp.id, fromTeamId: buyer.id, toTeamId: userTeamId },
              ],
              pickTransfers: pc.map((opt) => ({
                ...opt.pick,
                fromTeamId: buyer.id,
                toTeamId: userTeamId,
                protection: opt.isSwap ? undefined : opt.protection,
                isSwap: opt.isSwap || undefined,
              })),
            },
            '2팀 딜'
          );
        }
      }

      // 3) 3-team shop deal where a low-payroll facilitator takes buyer's matching contract
      if (results.filter((r) => r.modeTag === '3팀 다자간').length < 2 && bMatches[0] && (b1R[0] || b2R[0])) {
        const third = teams.find(
          (t) =>
            t.id !== userTeamId &&
            t.id !== buyer.id &&
            t.payroll < cba.luxuryTax &&
            t.players.some((tp) => !isProtectedCore(tp) && tp.salary <= shopPlayer.salary * 0.9 && tp.salary >= bMatches[0].salary * 0.5)
        );
        if (third) {
          const thirdOut = third.players.find(
            (tp) => !isProtectedCore(tp) && tp.salary <= shopPlayer.salary * 0.9 && tp.salary >= bMatches[0].salary * 0.5
          );
          if (thirdOut) {
            const pForUser: TradePickTransfer[] = b1R[0]
              ? [{ ...b1R[0], fromTeamId: buyer.id, toTeamId: userTeamId, protection: 'top10' }]
              : b2R[0]
                ? [{ ...b2R[0], fromTeamId: buyer.id, toTeamId: userTeamId }]
                : [];
            const pForThird: TradePickTransfer[] = b2R.find((pk) => !pForUser.some((u) => u.year === pk.year && u.round === pk.round))
              ? [{ ...b2R.find((pk) => !pForUser.some((u) => u.year === pk.year && u.round === pk.round))!, fromTeamId: buyer.id, toTeamId: third.id }]
              : [];
            tryAccept(
              {
                teamIds: [userTeamId, buyer.id, third.id],
                playerTransfers: [
                  { playerId: shopPlayer.id, fromTeamId: userTeamId, toTeamId: buyer.id },
                  { playerId: bMatches[0].id, fromTeamId: buyer.id, toTeamId: third.id },
                  { playerId: thirdOut.id, fromTeamId: third.id, toTeamId: userTeamId },
                ],
                pickTransfers: [...pForUser, ...pForThird],
              },
              '3팀 다자간',
              `${third.abbr}이 ${buyer.abbr}의 ${bMatches[0].name}을 흡수하고 ${thirdOut.name}을 귀 구단에 전달`
            );
          }
        }
      }
    }
  }

  return results.sort((a, b) => a.costScore - b.costScore).slice(0, maxResults);
}


