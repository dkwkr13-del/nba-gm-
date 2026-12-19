import type {
  CBAConfig,
  InboxMessage,
  MultiTeamTradeProposal,
  Player,
  Team,
} from '../../types/game';
import { buildTeamGmProfile } from './gmTendencyEngine';
import {
  getDaysUntilDeadline,
  getTradablePicks,
  getTradeDeadlineDate,
  validateMultiTeamTradeCBA,
} from '../cba/tradeEngine';

export interface DeadlineRivalBid {
  id: string;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  teamColor: string;
  gmName: string;
  gmArchetypeLabel: string;
  valueScore: number; // 45..99
  round: number;
  assetsSummary: string;
  urgencyQuote: string;
  cbaLegal: boolean;
  proposal: MultiTeamTradeProposal;
  isLeader: boolean;
}

export interface DeadlineBiddingWar {
  id: string;
  targetPlayerId: string;
  targetPlayerName: string;
  targetPlayerPos: string;
  targetPlayerOvr: number;
  targetPlayerAge: number;
  targetPlayerSalary: number;
  status: 'active' | 'resolved' | 'expired';
  bids: DeadlineRivalBid[];
}

export interface DeadlineTickerItem {
  id: string;
  hoursMark: number; // e.g. 48, 42, 36, ..., 1
  timestampLabel: string; // e.g. "D-42h 00m"
  tag: 'BIDDING' | 'RUMOR' | 'BREAKING' | 'MARKET';
  text: string;
  urgent?: boolean;
}

export interface DeadlineCountdownState {
  active: boolean;
  hoursRemaining: number; // 48 -> 0
  marketTemperature: number; // 55..99
  marketHeatLabel: string;
  biddingWars: DeadlineBiddingWar[];
  tickerFeed: DeadlineTickerItem[];
  hotBuyers: string[];
  hotSellers: string[];
  createdDate: string;
  /** Phase 37-C: 세이브 영속화 및 실제 2월 데드라인 D-2 자동 경보 연동 메타 */
  seasonStartYear?: number;
  autoTriggeredAtD2?: boolean;
  lastSyncedDate?: string;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getHeatLabel(temp: number): string {
  if (temp >= 92) return '폭발 직전 (FRENZY)';
  if (temp >= 82) return '과열 (HOT)';
  if (temp >= 70) return '활발 (ACTIVE)';
  return '탐색전 (WARMING)';
}

function pickSalaryMatchPlayers(
  rivalTeam: Team,
  targetSalary: number
): Player[] {
  const pool = [...rivalTeam.players]
    .filter((p) => !p.isTwoWay && !p.contract.toUpperCase().includes('NTC'))
    .sort((a, b) => Math.abs(a.salary - targetSalary * 0.88) - Math.abs(b.salary - targetSalary * 0.88));
  if (pool.length === 0) return [];
  const primary = pool[0];
  if (primary.salary >= targetSalary * 0.72 || pool.length === 1) {
    return [primary];
  }
  const deficit = targetSalary * 0.9 - primary.salary;
  const secondary = pool
    .slice(1)
    .sort((a, b) => Math.abs(a.salary - deficit) - Math.abs(b.salary - deficit))[0];
  return secondary ? [primary, secondary] : [primary];
}

function buildRivalBidForTarget(params: {
  userTeam: Team;
  rivalTeam: Team;
  target: Player;
  allTeams: Team[];
  cba: CBAConfig;
  round: number;
  sweetenPick: boolean;
  seedOffset: number;
}): DeadlineRivalBid {
  const { userTeam, rivalTeam, target, allTeams, cba, round, sweetenPick, seedOffset } = params;
  const gm = buildTeamGmProfile(rivalTeam, allTeams, cba);
  const matchPlayers = pickSalaryMatchPlayers(rivalTeam, target.salary);
  const rivalPicks = getTradablePicks(rivalTeam);
  const firstPick = rivalPicks.find((pk) => pk.round === '1R');
  const secondPick = rivalPicks.find((pk) => pk.round === '2R');

  const pickTransfers: MultiTeamTradeProposal['pickTransfers'] = [];
  if (firstPick && (target.ovr >= 81 || sweetenPick)) {
    pickTransfers.push({
      year: firstPick.year,
      round: '1R',
      desc: firstPick.desc,
      fromTeamId: rivalTeam.id,
      toTeamId: userTeam.id,
      protection: sweetenPick || target.ovr >= 85 ? 'unprotected' : 'top10',
    });
  }
  if (secondPick && (sweetenPick || pickTransfers.length === 0)) {
    pickTransfers.push({
      year: secondPick.year,
      round: '2R',
      desc: secondPick.desc,
      fromTeamId: rivalTeam.id,
      toTeamId: userTeam.id,
    });
  }

  const proposal: MultiTeamTradeProposal = {
    teamIds: [userTeam.id, rivalTeam.id],
    playerTransfers: [
      { playerId: target.id, fromTeamId: userTeam.id, toTeamId: rivalTeam.id },
      ...matchPlayers.map((p) => ({
        playerId: p.id,
        fromTeamId: rivalTeam.id,
        toTeamId: userTeam.id,
      })),
    ],
    pickTransfers,
  };

  const teamsMap = new Map(allTeams.map((t) => [t.id, t]));
  const cbaRes = validateMultiTeamTradeCBA(teamsMap, proposal, cba, '2027-02-04');
  const playerAssetScore = matchPlayers.reduce((sum, p) => sum + p.ovr * 0.52, 0);
  const pickScore = pickTransfers.reduce(
    (sum, pk) => sum + (pk.round === '1R' ? (pk.protection === 'unprotected' ? 22 : 16) : 7),
    0
  );
  const h = hashSeed(`${rivalTeam.id}:${target.id}:${round}:${seedOffset}`);
  const valueScore = Math.max(
    54,
    Math.min(98, Math.round(playerAssetScore + pickScore + (sweetenPick ? 6 : 0) + (h % 7) - 3))
  );

  const assetParts = [
    ...matchPlayers.map((p) => `${p.name} (${p.pos} · OVR ${p.ovr})`),
    ...pickTransfers.map((pk) =>
      pk.round === '1R'
        ? `${pk.year} 1R (${pk.protection === 'unprotected' ? '비보호' : pk.protection === 'top10' ? 'Top-10 보호' : pk.protection})`
        : `${pk.year} 2R`
    ),
  ];

  const quotes = [
    `${target.name} 영입이 우승 퍼즐의 마지막 조각입니다. 경쟁 팀보다 나은 조건을 테이블에 올렸습니다.`,
    `마감 시한 전에 바로 사인할 준비가 돼 있습니다. 이 패키지 이상은 리그 어디에도 없을 겁니다.`,
    `우리 팀 코어와 ${target.name}의 시너지가 확실합니다. 조건 조율이 필요하면 바로 협상실로 오시죠.`,
  ];

  return {
    id: `bid-${rivalTeam.id}-${target.id}-r${round}`,
    teamId: rivalTeam.id,
    teamAbbr: rivalTeam.abbr,
    teamName: rivalTeam.name,
    teamColor: rivalTeam.colors.primary,
    gmName: gm.gmName,
    gmArchetypeLabel: gm.gmArchetypeLabel,
    valueScore,
    round,
    assetsSummary: assetParts.join(' + ') || '드래프트 자산 패키지',
    urgencyQuote: quotes[(h + round) % quotes.length],
    cbaLegal: cbaRes.valid,
    proposal,
    isLeader: false,
  };
}

export function createInitialDeadlineCountdownState(params: {
  teams: Team[];
  userTeamId: string;
  tradeBlockIds: string[];
  currentDate: string;
  cba: CBAConfig;
  seasonStartYear?: number;
  autoTriggeredAtD2?: boolean;
  initialHoursRemaining?: number;
}): DeadlineCountdownState {
  const {
    teams,
    userTeamId,
    tradeBlockIds,
    currentDate,
    cba,
    seasonStartYear = 2026,
    autoTriggeredAtD2 = false,
    initialHoursRemaining = 48,
  } = params;
  const clampedHours = Math.max(1, Math.min(48, Math.round(initialHoursRemaining)));
  const initTemp = autoTriggeredAtD2
    ? clampedHours <= 12
      ? 94
      : clampedHours <= 24
        ? 88
        : 82
    : 76;

  const userTeam = teams.find((t) => t.id === userTeamId);
  if (!userTeam) {
    return {
      active: false,
      hoursRemaining: clampedHours,
      marketTemperature: 72,
      marketHeatLabel: getHeatLabel(72),
      biddingWars: [],
      tickerFeed: [],
      hotBuyers: [],
      hotSellers: [],
      createdDate: currentDate,
      seasonStartYear,
      autoTriggeredAtD2,
      lastSyncedDate: currentDate,
    };
  }

  const otherTeams = teams.filter((t) => t.id !== userTeamId);
  const rankedByOvr = [...otherTeams].sort((a, b) => b.teamOvr - a.teamOvr);
  const hotBuyers = rankedByOvr.slice(0, 5).map((t) => t.abbr);
  const hotSellers = [...rankedByOvr].reverse().slice(0, 5).map((t) => t.abbr);

  // Pick up to 3 marquee trade chips from user's roster (prioritizing trade block)
  const blockSet = new Set(tradeBlockIds);
  const candidates = [...userTeam.players]
    .filter((p) => !p.isTwoWay && !p.contract.toUpperCase().includes('NTC') && p.salary >= 6_000_000)
    .sort((a, b) => {
      const aBlk = blockSet.has(a.id) ? 0 : 1;
      const bBlk = blockSet.has(b.id) ? 0 : 1;
      if (aBlk !== bBlk) return aBlk - bBlk;
      return b.ovr - a.ovr;
    })
    .slice(0, 3);

  const biddingWars: DeadlineBiddingWar[] = candidates.map((target, idx) => {
    const h = hashSeed(`${target.id}:${currentDate}:${idx}`);
    const rivalPool = rankedByOvr.slice(0, 12);
    const chosenRivals: Team[] = [];
    for (let k = 0; k < rivalPool.length && chosenRivals.length < 3; k += 1) {
      const cand = rivalPool[(h + k * 3 + idx * 2) % rivalPool.length];
      if (!chosenRivals.some((r) => r.id === cand.id)) {
        chosenRivals.push(cand);
      }
    }

    const rawBids = chosenRivals.map((rival, bIdx) =>
      buildRivalBidForTarget({
        userTeam,
        rivalTeam: rival,
        target,
        allTeams: teams,
        cba,
        round: 1,
        sweetenPick: bIdx === 0,
        seedOffset: idx * 10 + bIdx,
      })
    );
    rawBids.sort((a, b) => b.valueScore - a.valueScore);
    const bids = rawBids.map((b, i) => ({ ...b, isLeader: i === 0 }));

    return {
      id: `war-${target.id}`,
      targetPlayerId: target.id,
      targetPlayerName: target.name,
      targetPlayerPos: target.pos,
      targetPlayerOvr: target.ovr,
      targetPlayerAge: target.age,
      targetPlayerSalary: target.salary,
      status: 'active',
      bids,
    };
  });

  const leadWar = biddingWars[0];
  const initMark = `D-${String(clampedHours).padStart(2, '0')}h 00m`;
  const initialTicker: DeadlineTickerItem[] = [
    {
      id: 'tick-init-1',
      hoursMark: clampedHours,
      timestampLabel: initMark,
      tag: 'BREAKING',
      text: autoTriggeredAtD2
        ? `🚨 [실제 2월 데드라인 D-2 자동 경보] ${getTradeDeadlineDate(seasonStartYear)} 마감을 앞두고 ${clampedHours}시간 워룸이 자동 개시되었습니다! ${hotBuyers.slice(0, 3).join('·')} 등 컨텐더들이 최종 올인 입찰에 돌입했습니다.`
        : `트레이드 데드라인 48시간 카운트다운 개시! ${hotBuyers.slice(0, 3).join('·')} 등 우승 컨텐더 구단들이 공격적 바이어 모드로 전환했습니다.`,
      urgent: true,
    },
    ...(leadWar
      ? [
          {
            id: 'tick-init-2',
            hoursMark: clampedHours,
            timestampLabel: initMark,
            tag: 'BIDDING' as const,
            text: `[다자간 입찰전 점화] ${leadWar.targetPlayerName}(OVR ${leadWar.targetPlayerOvr})을 두고 ${leadWar.bids.map((b) => b.teamAbbr).join(' · ')} 3파전 입찰 경쟁이 시작되었습니다!`,
            urgent: true,
          },
        ]
      : []),
    {
      id: 'tick-init-3',
      hoursMark: clampedHours,
      timestampLabel: initMark,
      tag: 'MARKET',
      text: `셀러 구단(${hotSellers.slice(0, 3).join('·')})들이 만기 계약과 1R 보호 픽 매물을 대거 시장에 내놓고 있습니다.`,
    },
  ];

  return {
    active: true,
    hoursRemaining: clampedHours,
    marketTemperature: initTemp,
    marketHeatLabel: getHeatLabel(initTemp),
    biddingWars,
    tickerFeed: initialTicker,
    hotBuyers,
    hotSellers,
    createdDate: currentDate,
    seasonStartYear,
    autoTriggeredAtD2,
    lastSyncedDate: currentDate,
  };
}

export function advanceDeadlineCountdown(params: {
  state: DeadlineCountdownState;
  hoursStep: number;
  teams: Team[];
  userTeamId: string;
  cba: CBAConfig;
  currentDate?: string;
}): DeadlineCountdownState {
  const { state, hoursStep, teams, userTeamId, cba, currentDate } = params;
  if (state.hoursRemaining <= 0) return state;

  const userTeam = teams.find((t) => t.id === userTeamId);
  const nextHours = Math.max(0, state.hoursRemaining - Math.max(1, hoursStep));
  const newTicker: DeadlineTickerItem[] = [];

  const nextTemp =
    nextHours === 0
      ? 62
      : Math.min(99, Math.round(76 + ((48 - nextHours) / 48) * 23));

  const nextWars: DeadlineBiddingWar[] = state.biddingWars.map((war, wIdx) => {
    if (war.status !== 'active') return war;
    if (nextHours === 0) {
      return { ...war, status: 'expired' };
    }
    const targetPlayer = userTeam?.players.find((p) => p.id === war.targetPlayerId);
    if (!targetPlayer || !userTeam) return war;

    // Escalate runner-up bid to create dramatic bidding war!
    const h = hashSeed(`${war.id}:${nextHours}:${wIdx}`);
    const challengerIdx = war.bids.length > 1 ? 1 + (h % (war.bids.length - 1)) : 0;

    const updatedBids = war.bids.map((bid, bIdx) => {
      if (bIdx !== challengerIdx) return { ...bid, isLeader: false };
      const rivalTeam = teams.find((t) => t.id === bid.teamId);
      if (!rivalTeam) return bid;
      const escalated = buildRivalBidForTarget({
        userTeam,
        rivalTeam,
        target: targetPlayer,
        allTeams: teams,
        cba,
        round: bid.round + 1,
        sweetenPick: true,
        seedOffset: nextHours + wIdx * 7,
      });
      const boostedScore = Math.min(99, Math.max(bid.valueScore + 4, escalated.valueScore + 3));
      const nextBid: DeadlineRivalBid = {
        ...escalated,
        valueScore: boostedScore,
        urgencyQuote:
          nextHours <= 6
            ? `마감까지 ${nextHours}시간 남았습니다! 비보호 픽과 최고 패키지를 전부 올렸습니다. 지금 결정하시죠!`
            : `경쟁 구단 오퍼를 뛰어넘기 위해 추가 드래프트 자산을 보강했습니다. (입찰 R${bid.round + 1})`,
      };
      if (wIdx === 0) {
        newTicker.push({
          id: `tick-esc-${nextHours}-${rivalTeam.id}`,
          hoursMark: nextHours,
          timestampLabel: `D-${String(nextHours).padStart(2, '0')}h 00m`,
          tag: 'BIDDING',
          text: `[역전 입찰!] ${rivalTeam.abbr} ${nextBid.gmName} 단장이 ${war.targetPlayerName} 영입 오퍼를 대폭 상향했습니다 (제안 가치 ${nextBid.valueScore}점 · ${nextBid.assetsSummary})`,
          urgent: nextHours <= 12,
        });
      }
      return nextBid;
    });

    updatedBids.sort((a, b) => b.valueScore - a.valueScore);
    return {
      ...war,
      bids: updatedBids.map((b, i) => ({ ...b, isLeader: i === 0 })),
    };
  });

  if (nextHours === 0) {
    newTicker.unshift({
      id: 'tick-closed-0',
      hoursMark: 0,
      timestampLabel: 'DEADLINE 00:00',
      tag: 'BREAKING',
      text: '🔔 NBA 트레이드 데드라인 공식 마감! 이제부터 바이아웃 마켓과 10일 단기 계약으로 플레이오프 최종 로스터를 보강할 수 있습니다.',
      urgent: true,
    });
  } else if (nextHours <= 6 && state.hoursRemaining > 6) {
    newTicker.unshift({
      id: `tick-final6-${nextHours}`,
      hoursMark: nextHours,
      timestampLabel: `D-${String(nextHours).padStart(2, '0')}h 00m`,
      tag: 'BREAKING',
      text: `🚨 데드라인 최종 ${nextHours}시간 돌입! 리그 전역에서 막판 3팀 블록버스터 협상 전화가 폭주하고 있습니다.`,
      urgent: true,
    });
  } else if (newTicker.length === 0) {
    const b1 = state.hotBuyers[nextHours % Math.max(1, state.hotBuyers.length)] ?? 'BOS';
    const s1 = state.hotSellers[nextHours % Math.max(1, state.hotSellers.length)] ?? 'UTA';
    newTicker.push({
      id: `tick-rumor-${nextHours}`,
      hoursMark: nextHours,
      timestampLabel: `D-${String(nextHours).padStart(2, '0')}h 00m`,
      tag: 'RUMOR',
      text: `${b1} 프론트가 ${s1}의 베테랑 3&D 윙 영입을 위해 2라운드 픽 복수 패키지를 타진 중이라는 속보입니다.`,
    });
  }

  return {
    ...state,
    hoursRemaining: nextHours,
    marketTemperature: nextTemp,
    marketHeatLabel: getHeatLabel(nextTemp),
    biddingWars: nextWars,
    tickerFeed: [...newTicker, ...state.tickerFeed].slice(0, 20),
    lastSyncedDate: currentDate ?? state.lastSyncedDate ?? state.createdDate,
  };
}

export interface DeadlineD2AutoTriggerResult {
  state: DeadlineCountdownState | null;
  justTriggered: boolean;
  justClosed: boolean;
  inboxMessage: InboxMessage | null;
  logMessage: string | null;
}

/**
 * Phase 37-C: 실제 NBA 2월 트레이드 데드라인 D-2(마감 48시간 전) 자동 발동 · 캘린더 동기화 평가기
 * - daysLeft ∈ [0, 2]: 해당 시즌 최초 도달 시 D-Day 48시간 워룸을 자동 생성하고 소식함 긴급 경보 발송
 * - 이미 자동 발동된 상태에서 날짜가 D-1/D-0으로 전진하면 남은 시간(24h/12h)을 자동 동기화하며 역전 입찰 발생
 * - daysLeft < 0: 데드라인 공식 마감 처리 (hoursRemaining = 0, 모든 활성 입찰 expired)
 */
export function evaluateDeadlineD2AutoTrigger(params: {
  existing: DeadlineCountdownState | null;
  teams: Team[];
  userTeamId: string | null;
  tradeBlockIds: string[];
  currentDate: string;
  seasonStartYear: number;
  cba: CBAConfig;
}): DeadlineD2AutoTriggerResult {
  const { existing, teams, userTeamId, tradeBlockIds, currentDate, seasonStartYear, cba } = params;
  if (!userTeamId) {
    return { state: existing, justTriggered: false, justClosed: false, inboxMessage: null, logMessage: null };
  }

  const daysLeft = getDaysUntilDeadline(currentDate, seasonStartYear);
  const deadlineDate = getTradeDeadlineDate(seasonStartYear);

  // 1) Past official deadline -> auto-close any open countdown for this season
  if (daysLeft < 0) {
    if (existing && existing.hoursRemaining > 0 && (existing.seasonStartYear ?? seasonStartYear) === seasonStartYear) {
      const closed = advanceDeadlineCountdown({
        state: existing,
        hoursStep: existing.hoursRemaining,
        teams,
        userTeamId,
        cba,
        currentDate,
      });
      return {
        state: { ...closed, active: false, lastSyncedDate: currentDate },
        justTriggered: false,
        justClosed: true,
        inboxMessage: null,
        logMessage: `🔔 [${deadlineDate}] NBA 트레이드 데드라인이 공식 마감되어 D-Day 48시간 워룸이 종료되었습니다.`,
      };
    }
    return { state: existing, justTriggered: false, justClosed: false, inboxMessage: null, logMessage: null };
  }

  // 2) Outside D-2 window (> 2 days left) -> keep existing persisted state untouched
  if (daysLeft > 2) {
    return { state: existing, justTriggered: false, justClosed: false, inboxMessage: null, logMessage: null };
  }

  // 3) Inside real February D-2 window (0 <= daysLeft <= 2)
  const targetCeilingHours = daysLeft === 0 ? 12 : daysLeft === 1 ? 24 : 48;
  const alreadyTriggeredThisSeason =
    Boolean(existing?.autoTriggeredAtD2) && (existing?.seasonStartYear ?? seasonStartYear) === seasonStartYear;

  if (!alreadyTriggeredThisSeason) {
    // First arrival at D-2 (or jumped directly into D-1 / D-0)
    const fresh = createInitialDeadlineCountdownState({
      teams,
      userTeamId,
      tradeBlockIds,
      currentDate,
      cba,
      seasonStartYear,
      autoTriggeredAtD2: true,
      initialHoursRemaining: targetCeilingHours,
    });
    const leadWar = fresh.biddingWars[0];
    const leadSummary = leadWar
      ? `핵심 매물 ${leadWar.targetPlayerName}(OVR ${leadWar.targetPlayerOvr})을 두고 ${leadWar.bids.map((b) => b.teamAbbr).join('·')} 구단이 즉각 3파전 입찰을 개시했습니다.`
      : `컨텐더 구단(${fresh.hotBuyers.slice(0, 3).join('·')})들이 최종 올인 패키지를 타진하고 있습니다.`;

    const inboxMessage: InboxMessage = {
      id: `msg-deadline-d2-auto-${seasonStartYear}`,
      date: currentDate,
      category: 'assistant',
      senderName: 'NBA 리그 트레이드 데스크',
      senderRole: 'Trade Deadline War Room Alert',
      subject: `🚨 [D-2 자동 경보] 트레이드 데드라인 ${targetCeilingHours}시간 카운트다운 워룸 개시!`,
      body:
        `${seasonStartYear}-${String(seasonStartYear + 1).slice(2)} 시즌 공식 트레이드 데드라인(${deadlineDate})까지 D-${daysLeft}(잔여 ${targetCeilingHours}시간)에 진입했습니다.\n\n` +
        `${leadSummary}\n\n` +
        `• 현재 시장 과열도: ${fresh.marketTemperature}° (${fresh.marketHeatLabel})\n` +
        `• 세이브 영속화 동기화 완료: D-Day 48시간 워룸의 모든 입찰전 진행 상태는 자동 저장됩니다.\n\n` +
        `[트레이드 → D-Day 48시간 워룸]에서 실시간 경쟁 입찰을 확인하고 즉시 대화형 협상실에 입장하세요!`,
      read: false,
      requiresAction: true,
      quickLinkTab: 'trade',
      quickLinkLabel: 'D-Day 48시간 워룸 입장',
    };

    const logMessage = `🚨 [데드라인 D-${daysLeft} 자동 경보] ${deadlineDate} 마감 앞두고 D-Day 48시간 워룸 자동 발동! (시장 과열도 ${fresh.marketTemperature}°)`;
    return {
      state: fresh,
      justTriggered: true,
      justClosed: false,
      inboxMessage,
      logMessage,
    };
  }

  // Already auto-triggered this season -> sync hours down if calendar moved closer to deadline
  if (existing && existing.hoursRemaining > targetCeilingHours) {
    const synced = advanceDeadlineCountdown({
      state: existing,
      hoursStep: existing.hoursRemaining - targetCeilingHours,
      teams,
      userTeamId,
      cba,
      currentDate,
    });
    return {
      state: synced,
      justTriggered: false,
      justClosed: false,
      inboxMessage: null,
      logMessage: null,
    };
  }

  if (existing && existing.lastSyncedDate !== currentDate) {
    return {
      state: { ...existing, lastSyncedDate: currentDate },
      justTriggered: false,
      justClosed: false,
      inboxMessage: null,
      logMessage: null,
    };
  }

  return { state: existing, justTriggered: false, justClosed: false, inboxMessage: null, logMessage: null };
}

