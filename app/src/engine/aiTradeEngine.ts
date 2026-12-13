import { tradeRestriction } from './tradeRules';
import { apronPay } from './financeBook';
import type {
  ActivityLog,
  CBAConfig,
  InboxMessage,
  IncomingTradeOffer,
  LeagueTradeRecord,
  MultiTeamTradeProposal,
  Player,
  Team,
} from '../types/game';
import { addDaysIso, formatMillions } from '../utils/format';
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
  validateMultiTeamTradeCBA,
} from './tradeEngine';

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
export function generateTradeBlock(teams: Team[], userTeamId: string | null, date?:string): TradeBlockEntry[] {
  const entries: TradeBlockEntry[] = [];

  for (const t of teams) {
    if (t.id === userTeamId) continue;
    const stance = getTeamLiveStance(t, teams);
    if (stance === 'Buyer') continue;

    const candidates = t.players
      .filter(
        (p) =>
          !p.isTwoWay && (!date || !tradeRestriction(p,date)) &&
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
      .filter((p) => !isProtectedCore(p) && !tradeRestriction(p,date) && p.ovr >= 75 && p.ovr <= 88 && (p.age >= 25 || p.isExpiring))
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, 4);

    if (sellerTargets.length === 0) continue;

    for (const buyer of buyers.slice(0, 10)) {
      if (buyer.id === seller.id) continue;
      const buyerPicks = getTradablePicks(buyer, seasonStartYear);
      const buyer1R = buyerPicks.filter((pk) => pk.round === '1R');
      const buyer2R = buyerPicks.filter((pk) => pk.round === '2R');

      for (const target of sellerTargets) {
        // Buyer looks for a matching salary player (lower OVR or younger prospect/expiring)
        const buyerMatches = buyer.players
          .filter(
            (bp) =>
              !isProtectedCore(bp) && !tradeRestriction(bp,date) &&
              bp.ovr < target.ovr &&
              bp.salary >= target.salary * 0.65 &&
              bp.salary <= target.salary * 1.35
          )
          .sort((a, b) => Math.abs(a.salary - target.salary) - Math.abs(b.salary - target.salary))
          .slice(0, 3);

        for (const bp of buyerMatches) {
          // Try package with 0, 1x 2R, 1x 1R, or 1x 1R + 2R pick sweetener
          const pickCombos: typeof buyerPicks[] = [
            [],
            ...(buyer2R[0] ? [[buyer2R[0]]] : []),
            ...(buyer1R[0] ? [[buyer1R[0]]] : []),
            ...(buyer1R[0] && buyer2R[0] ? [[buyer1R[0], buyer2R[0]]] : []),
          ];

          for (const sweetPicks of pickCombos) {
            const proposal: MultiTeamTradeProposal = {
              teamIds: [buyer.id, seller.id],
              playerTransfers: [
                { playerId: target.id, fromTeamId: seller.id, toTeamId: buyer.id },
                { playerId: bp.id, fromTeamId: buyer.id, toTeamId: seller.id },
              ],
              pickTransfers: sweetPicks.map((pk) => ({
                ...pk,
                fromTeamId: buyer.id,
                toTeamId: seller.id,
              })),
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
      .filter((p) => !isProtectedCore(p) && !tradeRestriction(p,date) && p.ovr >= 77 && p.ovr <= 88 && p.salary >= 10_000_000)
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
              !isProtectedCore(bp) && !tradeRestriction(bp,date) &&
              bp.ovr < target.ovr &&
              bp.salary >= target.salary * 0.72 &&
              bp.salary <= target.salary * 1.2
          );
          if (!buyerOutgoing) continue;

          const thirdOutgoing = third.players.find(
            (tp) =>
              !isProtectedCore(tp) && !tradeRestriction(tp,date) &&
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

    const applied = applyMultiTeamTrade(workingTeams, proposal, effectiveEnd, season, true,cba);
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
    ...userOutPicks.map((pk) => `${pk.year} ${pk.round} 드래프트 픽`),
  ];
  const userGetLines = [
    ...aiOutPlayers.map((p) => `${p.name} (${p.pos}, OVR ${p.ovr}, ${formatMillions(p.salary)})`),
    ...aiOutPicks.map((pk) => `${pk.year} ${pk.round} 드래프트 픽`),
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
    const focused = userTeam.players.find((p) => p.id === focusPlayerId && !p.isTwoWay && !tradeRestriction(p,currentDate));
    if (focused) {
      targetPlayers = [focused];
      isFromBlock = true;
    }
  } else {
    const blockPlayers = userTeam.players.filter(
      (p) => !p.isTwoWay && userTradeBlockIds.includes(p.id) && !tradeRestriction(p,currentDate)
    );
    if (blockPlayers.length > 0) {
      targetPlayers = shuffled(blockPlayers).slice(0, 3);
      isFromBlock = true;
    } else {
      // Unprompted AI inquiry targets: rotation veterans, expiring contracts, or solid starters (protect untouchables & NTC)
      const organic = userTeam.players
        .filter(
          (p) =>
            !p.isTwoWay && !tradeRestriction(p,currentDate) &&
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
  const aiCandidates = shuffled(teams.filter((t) => t.id !== userTeamId && !usedAiTeamIds.has(t.id)
    && (t.relations?.[userTeamId]?.resumeOn ?? '') <= currentDate)).sort(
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
        .filter((p) => !isProtectedCore(p) && !tradeRestriction(p,currentDate) && p.id !== target.id)
        .sort((a, b) => Math.abs(a.salary - target.salary) - Math.abs(b.salary - target.salary));

      const candidatePackages: {
        aiPlayers: Player[];
        aiPicks: typeof aiPicks;
      }[] = [];

      // 1) Cap-space absorption package (pick-only offer if AI team has room)
      const capRoom = Math.max(0, cba.salaryCap - aiTeam.payroll);
      if (capRoom >= target.salary) {
        if (ai1R[0]) candidatePackages.push({ aiPlayers: [], aiPicks: [ai1R[0]] });
        if (ai2R[0]) candidatePackages.push({ aiPlayers: [], aiPicks: [ai2R[0]] });
      }

      // 2) Single matching player + 0 / 2R / 1R / 1R+2R pick combos
      const singleMatches = aiPool
        .filter((p) => p.salary >= target.salary * 0.52 && p.salary <= target.salary * 1.45)
        .slice(0, 5);

      for (const mp of singleMatches) {
        candidatePackages.push({ aiPlayers: [mp], aiPicks: [] });
        if (ai2R[0]) candidatePackages.push({ aiPlayers: [mp], aiPicks: [ai2R[0]] });
        if (ai1R[0]) candidatePackages.push({ aiPlayers: [mp], aiPicks: [ai1R[0]] });
        if (ai1R[0] && ai2R[0]) candidatePackages.push({ aiPlayers: [mp], aiPicks: [ai1R[0], ai2R[0]] });
      }

      // 3) 2-for-1 salary aggregation package (only if AI team is below 2nd Apron and target salary >= $15M)
      if (apronPay(aiTeam) < cba.secondApron && target.salary >= 15_000_000) {
        const midContracts = aiPool
          .filter((p) => p.salary >= target.salary * 0.22 && p.salary <= target.salary * 0.72)
          .slice(0, 5);
        for (let i = 0; i < midContracts.length; i++) {
          for (let j = i + 1; j < midContracts.length; j++) {
            const sum = midContracts[i].salary + midContracts[j].salary;
            if (sum >= target.salary * 0.78 && sum <= target.salary * 1.25) {
              candidatePackages.push({ aiPlayers: [midContracts[i], midContracts[j]], aiPicks: [] });
              if (ai1R[0]) {
                candidatePackages.push({ aiPlayers: [midContracts[i], midContracts[j]], aiPicks: [ai1R[0]] });
              }
            }
          }
        }
      }

      let bestProposal: MultiTeamTradeProposal | null = null;
      let bestUserRatio = 0;

      for (const pkg of candidatePackages) {
        const proposal: MultiTeamTradeProposal = {
          teamIds: [userTeamId, aiTeam.id],
          playerTransfers: [
            { playerId: target.id, fromTeamId: userTeamId, toTeamId: aiTeam.id },
            ...pkg.aiPlayers.map((p) => ({ playerId: p.id, fromTeamId: aiTeam.id, toTeamId: userTeamId })),
          ],
          pickTransfers: pkg.aiPicks.map((pk) => ({
            ...pk,
            fromTeamId: aiTeam.id,
            toTeamId: userTeamId,
          })),
        };

        const cbaRes = validateMultiTeamTradeCBA(teamsMap, proposal, cba, currentDate, seasonStartYear);
        if (!cbaRes.valid) continue;

        const aiEval = evaluateMultiTeamTradeAI(teamsMap, proposal, userTeamId, teams, currentDate, seasonStartYear);
        if (!aiEval.allAccepted) continue;

        const userValReceived =
          pkg.aiPlayers.reduce((sum, p) => sum + playerTradeValue(p, userTeam.gm.direction, userStance), 0) +
          pkg.aiPicks.reduce(
            (sum, pk) => sum + pickTradeValue(pk, userTeam.gm.direction, userStance, seasonStartYear),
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

