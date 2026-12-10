import type {
  ActivityLog,
  CBAConfig,
  InboxMessage,
  LeagueTradeRecord,
  MultiTeamTradeProposal,
  Player,
  Team,
} from '../types/game';
import {
  applyMultiTeamTrade,
  evaluateMultiTeamTradeAI,
  getDaysUntilDeadline,
  getTeamLiveStance,
  getTradablePicks,
  getTradeDeadlineDate,
  type LiveTradeStance,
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
      const buyer1R = buyerPicks.filter((pk) => pk.round === '1R');
      const buyer2R = buyerPicks.filter((pk) => pk.round === '2R');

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

    const applied = applyMultiTeamTrade(workingTeams, proposal, effectiveEnd, season, true);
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
