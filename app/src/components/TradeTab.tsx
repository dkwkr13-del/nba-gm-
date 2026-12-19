import { useEffect, useMemo, useState } from 'react';
import { applyQuickFilters } from '../engine/playerFilterEngine';
import { PlayerQuickFilterBar } from './PlayerQuickFilterBar';
import {
  ArrowLeftRight,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Clock,
  Flame,
  GitBranch,
  History,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Store,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  type AiCounterOfferResult,
  findMultiTeamTradeProposals,
  generateAiCounterOfferForProposal,
  generateTradeBlock,
  type TradeFinderResult,
} from '../engine/aiTradeEngine';
import {
  formatTradeRestrictionBadge,
  getActiveTeamTpes,
  getActiveTradeRestriction,
  getPlayerPoisonPillInfo,
  getPlayerTradeKickerInfo,
  getTeamTradeCashStatus,
} from '../engine/cbaRulesEngine';
import { evaluateOwnerLuxuryTaxGate } from '../engine/frontOfficeEngine';
import { formatPickTransferLabel, PICK_PROTECTION_META } from '../engine/pickProtectionEngine';
import {
  evaluateMultiTeamTradeAI,
  getDaysUntilDeadline,
  getTeamLiveStance,
  getTradablePicks,
  getTradeDeadlineDate,
  isDeadlinePanicWindow,
  type LiveTradeStance,
  type TeamTradeAIEval,
  validateMultiTeamTradeCBA,
} from '../engine/tradeEngine';
import { useGameStore } from '../store/gameStore';
import type { IncomingTradeOffer, MultiTeamTradeProposal, PickProtectionType, Team } from '../types/game';
import { formatMillions, formatMoney, getCapTier, getOvrTier } from '../utils/format';
import { AiGmMarketPanel, PartnerGmBriefingStrip } from './AiGmMarketPanel';
import { DeadlineCountdownWarRoom } from './DeadlineCountdownWarRoom';
import { BuyoutMarketPanel, WaiverWirePanel, WarRoomPanel } from './DeadlineWarRoomPanels';
import { TradeTreePanel } from './TradeTreePanel';

type TradeSubTab =
  | 'warroom'
  | 'deadline_live'
  | 'machine'
  | 'finder'
  | 'gm_market'
  | 'waivers'
  | 'buyout'
  | 'block'
  | 'trade_tree'
  | 'history';
type TradeMode = '2team' | '3team';

function stanceMeta(stance: LiveTradeStance): { label: string; badgeClass: string } {
  if (stance === 'Buyer') return { label: 'Buyer (매수)', badgeClass: 'badge-green' };
  if (stance === 'Seller') return { label: 'Seller (매각)', badgeClass: 'badge-red' };
  return { label: 'Watcher (관망)', badgeClass: 'badge-amber' };
}

function buildRoutesFromProposal(proposal: MultiTeamTradeProposal | null): {
  playerDest: Record<string, string>;
  pickDest: Record<string, string>;
  pickTerms: Record<string, { protection: PickProtectionType; isSwap: boolean }>;
  cashOut: Record<string, { toTeamId: string; amount: number }>;
} {
  if (!proposal) return { playerDest: {}, pickDest: {}, pickTerms: {}, cashOut: {} };
  const playerDest: Record<string, string> = {};
  for (const tr of proposal.playerTransfers) {
    playerDest[tr.playerId] = tr.toTeamId;
  }
  const pickDest: Record<string, string> = {};
  const pickTerms: Record<string, { protection: PickProtectionType; isSwap: boolean }> = {};
  for (const pk of proposal.pickTransfers) {
    const key = `${pk.fromTeamId}-${pk.year}-${pk.round}`;
    pickDest[key] = pk.toTeamId;
    if (pk.round === '1R' && (pk.isSwap || (pk.protection && pk.protection !== 'unprotected'))) {
      pickTerms[key] = {
        protection: pk.isSwap ? 'unprotected' : (pk.protection ?? 'unprotected'),
        isSwap: Boolean(pk.isSwap),
      };
    }
  }
  const cashOut: Record<string, { toTeamId: string; amount: number }> = {};
  for (const ct of proposal.cashTransfers ?? []) {
    if (ct.amount > 0) {
      cashOut[ct.fromTeamId] = { toTeamId: ct.toTeamId, amount: ct.amount };
    }
  }
  return { playerDest, pickDest, pickTerms, cashOut };
}

function buildRoutesFromDraft(draft: IncomingTradeOffer | null) {
  return buildRoutesFromProposal(draft?.proposal ?? null);
}

export function TradeTab() {
  const {
    teams,
    userTeamId,
    cba,
    currentDate,
    seasonStartYear,
    inbox,
    frontOffice,
    deadlineMarket,
    deadlineCountdown,
    boardOfGovernors,
    leagueTrades,
    leagueSettings,
    userTradeBlockIds,
    counterOfferDraft,
    tradePartnerDraftId,
    tradeInitialSubTab,
    clearTradeInitialSubTab,
    executeMultiTeamTrade,
    commissionerForceTrade,
    requestOwnerBudgetException,
    toggleUserTradeBlock,
    shopPlayerForOffers,
    clearCounterOfferDraft,
    clearTradePartnerDraft,
    openPlayerProfile,
    openNegotiationDialogue,
    openTradeInFiveYearPlanner,
  } = useGameStore();
  const userTeam = teams.find((t) => t.id === userTeamId);
  const otherTeams = useMemo(() => teams.filter((t) => t.id !== userTeamId), [teams, userTeamId]);

  const initialRoutes = buildRoutesFromDraft(counterOfferDraft);
  const [subTab, setSubTab] = useState<TradeSubTab>(
    tradeInitialSubTab
      ? tradeInitialSubTab
      : counterOfferDraft || tradePartnerDraftId
        ? 'machine'
        : deadlineCountdown?.autoTriggeredAtD2 && deadlineCountdown.hoursRemaining > 0
          ? 'deadline_live'
          : 'warroom'
  );
  const [tradeMode, setTradeMode] = useState<TradeMode>(
    counterOfferDraft?.proposal.teamIds.length === 3 ? '3team' : '2team'
  );
  const [partnerBId, setPartnerBId] = useState<string>(
    counterOfferDraft?.proposingTeamId ?? tradePartnerDraftId ?? otherTeams[0]?.id ?? ''
  );
  const [partnerCId, setPartnerCId] = useState<string>(otherTeams[1]?.id ?? '');

  // Routing maps:
  // playerDest[playerId] = destination teamId
  // pickDest["${fromTeamId}-${year}-${round}"] = destination teamId
  // pickTerms[key] = { protection, isSwap } (Phase 25 1R 픽 보호/스왑)
  // cashOut[fromTeamId] = { toTeamId, amount } (Phase 29 트레이드 현금)
  const [playerDest, setPlayerDest] = useState<Record<string, string>>(initialRoutes.playerDest);
  const [pickDest, setPickDest] = useState<Record<string, string>>(initialRoutes.pickDest);
  const [pickTerms, setPickTerms] = useState<Record<string, { protection: PickProtectionType; isSwap: boolean }>>(
    initialRoutes.pickTerms
  );
  const [cashOut, setCashOut] = useState<Record<string, { toTeamId: string; amount: number }>>(
    initialRoutes.cashOut
  );
  const [lastResponses, setLastResponses] = useState<TeamTradeAIEval[] | null>(null);
  const [aiCounterOffer, setAiCounterOffer] = useState<AiCounterOfferResult | null>(null);
  const [appliedDraftId, setAppliedDraftId] = useState<string | null>(counterOfferDraft?.id ?? null);
  const [appliedPartnerDraftId, setAppliedPartnerDraftId] = useState<string | null>(tradePartnerDraftId);

  useEffect(() => {
    if (tradeInitialSubTab) {
      clearTradeInitialSubTab();
    }
  }, [tradeInitialSubTab, clearTradeInitialSubTab]);

  // Phase 26: Multi-Team Trade Finder state
  const [finderMode, setFinderMode] = useState<'acquire' | 'shop'>('acquire');
  const [finderTeamId, setFinderTeamId] = useState<string>(otherTeams[0]?.id ?? '');
  const [finderPlayerId, setFinderPlayerId] = useState<string>('');
  const [finderResults, setFinderResults] = useState<TradeFinderResult[] | null>(null);

  if (counterOfferDraft && counterOfferDraft.id !== appliedDraftId) {
    const routes = buildRoutesFromDraft(counterOfferDraft);
    setAppliedDraftId(counterOfferDraft.id);
    setSubTab('machine');
    setTradeMode(counterOfferDraft.proposal.teamIds.length === 3 ? '3team' : '2team');
    setPartnerBId(counterOfferDraft.proposingTeamId);
    setPlayerDest(routes.playerDest);
    setPickDest(routes.pickDest);
    setPickTerms(routes.pickTerms);
    setCashOut(routes.cashOut);
    setLastResponses(null);
    setAiCounterOffer(null);
  }

  if (tradePartnerDraftId && tradePartnerDraftId !== appliedPartnerDraftId) {
    setAppliedPartnerDraftId(tradePartnerDraftId);
    setSubTab('machine');
    setTradeMode('2team');
    setPartnerBId(tradePartnerDraftId);
    setPlayerDest({});
    setPickDest({});
    setPickTerms({});
    setCashOut({});
    setLastResponses(null);
    setAiCounterOffer(null);
  }

  // Filters for Trade Block & History
  const [tradeQuickFilters, setTradeQuickFilters] = useState<string[]>([]);
  const [blockFilter, setBlockFilter] = useState<'all' | 'Seller' | 'Watcher' | 'expiring'>('all');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'multi' | 'ai' | 'user'>('all');

  const pendingOfferCount = inbox.filter((m) => m.tradeOffer && m.tradeOffer.status === 'pending').length;
  const activeWaiverCount = (deadlineMarket?.waiverWire ?? []).filter((w) => w.status === 'on_waivers').length;
  const availableBuyoutCount = (deadlineMarket?.buyoutMarket ?? []).filter((b) => b.status === 'available').length;

  const teamsMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const stanceMap = useMemo(() => {
    const map = new Map<string, LiveTradeStance>();
    for (const t of teams) map.set(t.id, getTeamLiveStance(t, teams));
    return map;
  }, [teams]);

  const tradeBlock = useMemo(() => generateTradeBlock(teams, userTeamId), [teams, userTeamId]);

  if (!userTeam) return null;

  // Ensure partner B & C are valid & mutually distinct
  const safePartnerB = teamsMap.get(partnerBId) && partnerBId !== userTeam.id ? teamsMap.get(partnerBId)! : otherTeams[0];
  const fallbackC = otherTeams.find((t) => t.id !== safePartnerB?.id) ?? otherTeams[1];
  const safePartnerC =
    teamsMap.get(partnerCId) && partnerCId !== userTeam.id && partnerCId !== safePartnerB?.id
      ? teamsMap.get(partnerCId)!
      : fallbackC;

  if (!safePartnerB || !safePartnerC) return null;

  const activeTeams: Team[] = tradeMode === '3team' ? [userTeam, safePartnerB, safePartnerC] : [userTeam, safePartnerB];
  const activeIdSet = new Set(activeTeams.map((t) => t.id));

  // Build normalized MultiTeamTradeProposal from playerDest, pickDest & cashOut
  const proposal: MultiTeamTradeProposal = (() => {
    const playerTransfers: MultiTeamTradeProposal['playerTransfers'] = [];
    const pickTransfers: MultiTeamTradeProposal['pickTransfers'] = [];
    const cashTransfers: NonNullable<MultiTeamTradeProposal['cashTransfers']> = [];

    for (const srcTeam of activeTeams) {
      for (const p of srcTeam.players) {
        const dst = playerDest[p.id];
        if (dst && dst !== srcTeam.id && activeIdSet.has(dst)) {
          playerTransfers.push({ playerId: p.id, fromTeamId: srcTeam.id, toTeamId: dst });
        }
      }
      const tradable = getTradablePicks(srcTeam, seasonStartYear);
      for (const pk of tradable) {
        const key = `${srcTeam.id}-${pk.year}-${pk.round}`;
        const dst = pickDest[key];
        if (dst && dst !== srcTeam.id && activeIdSet.has(dst)) {
          const term = pk.round === '1R' ? pickTerms[key] : undefined;
          pickTransfers.push({
            year: pk.year,
            round: pk.round,
            desc: pk.desc,
            fromTeamId: srcTeam.id,
            toTeamId: dst,
            protection: term && !term.isSwap ? term.protection : undefined,
            isSwap: term?.isSwap || undefined,
          });
        }
      }
      const cashEntry = cashOut[srcTeam.id];
      if (
        cashEntry &&
        cashEntry.amount > 0 &&
        cashEntry.toTeamId !== srcTeam.id &&
        activeIdSet.has(cashEntry.toTeamId)
      ) {
        cashTransfers.push({
          fromTeamId: srcTeam.id,
          toTeamId: cashEntry.toTeamId,
          amount: cashEntry.amount,
        });
      }
    }

    return {
      teamIds: activeTeams.map((t) => t.id),
      playerTransfers,
      pickTransfers,
      ...(cashTransfers.length > 0 ? { cashTransfers } : {}),
    };
  })();

  const cbaCheck = validateMultiTeamTradeCBA(teamsMap, proposal, cba, currentDate, seasonStartYear, {
    enforceSecondApron: leagueSettings.enforceSecondApron,
    secondApronAllowTwoPlayerAgg: boardOfGovernors?.activeRules.secondApronAllowTwoPlayerAgg ?? false,
  });
  const userPostTradePayroll = cbaCheck.perTeam[userTeam.id]?.postPayroll ?? userTeam.payroll;
  const tradeOwnerGate = evaluateOwnerLuxuryTaxGate({
    team: userTeam,
    projectedPayroll: userPostTradePayroll,
    context: 'trade',
    frontOffice,
    cba,
    seasonStartYear,
    dealLabel: `${activeTeams.map((t) => t.abbr).join('↔')} 트레이드`,
  });
  const aiEval = evaluateMultiTeamTradeAI(
    teamsMap,
    proposal,
    userTeam.id,
    teams,
    currentDate,
    seasonStartYear,
    leagueSettings.tradeDifficulty,
    cba
  );

  const deadlineDate = getTradeDeadlineDate(seasonStartYear);
  const daysLeft = getDaysUntilDeadline(currentDate, seasonStartYear);
  const panicWindow = isDeadlinePanicWindow(currentDate, seasonStartYear);
  const offseasonOpen = `${seasonStartYear + 1}-06-25`;
  const isClosed = currentDate > deadlineDate && currentDate < offseasonOpen;

  const totalAssetsMoved =
    proposal.playerTransfers.length +
    proposal.pickTransfers.length +
    (proposal.cashTransfers?.length ?? 0);

  const clearSelections = () => {
    setPlayerDest({});
    setPickDest({});
    setPickTerms({});
    setCashOut({});
    setLastResponses(null);
    setAiCounterOffer(null);
  };

  const applyProposalToMachine = (nextProp: MultiTeamTradeProposal) => {
    const partnerIds = nextProp.teamIds.filter((id) => id !== userTeam.id);
    if (partnerIds.length >= 2) {
      setTradeMode('3team');
      setPartnerBId(partnerIds[0]);
      setPartnerCId(partnerIds[1]);
    } else if (partnerIds.length === 1) {
      setTradeMode('2team');
      setPartnerBId(partnerIds[0]);
    }
    const routes = buildRoutesFromProposal(nextProp);
    setPlayerDest(routes.playerDest);
    setPickDest(routes.pickDest);
    setPickTerms(routes.pickTerms);
    setCashOut(routes.cashOut);
    setLastResponses(null);
    setAiCounterOffer(null);
    setSubTab('machine');
  };

  const handleRequestAiCounter = () => {
    const res = generateAiCounterOfferForProposal({
      teams,
      userTeamId: userTeam.id,
      proposal,
      cba,
      currentDate,
      seasonStartYear,
      tradeDifficulty: leagueSettings.tradeDifficulty,
      enforceSecondApron: leagueSettings.enforceSecondApron,
    });
    setAiCounterOffer(res);
  };

  const safeFinderTeam =
    teamsMap.get(finderTeamId) && finderTeamId !== userTeam.id
      ? teamsMap.get(finderTeamId)!
      : otherTeams[0];
  const finderPlayerPool =
    finderMode === 'acquire'
      ? [...(safeFinderTeam?.players ?? [])].filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr)
      : [...userTeam.players].filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
  const safeFinderPlayer =
    finderPlayerPool.find((p) => p.id === finderPlayerId) ?? finderPlayerPool[0] ?? null;

  const handleRunTradeFinder = () => {
    if (!safeFinderPlayer) return;
    const found = findMultiTeamTradeProposals({
      teams,
      userTeamId: userTeam.id,
      mode: finderMode,
      targetPlayerId: safeFinderPlayer.id,
      targetTeamId: finderMode === 'acquire' ? safeFinderTeam?.id : undefined,
      cba,
      currentDate,
      seasonStartYear,
      tradeDifficulty: leagueSettings.tradeDifficulty,
      enforceSecondApron: leagueSettings.enforceSecondApron,
      maxResults: 6,
    });
    setFinderResults(found);
  };

  const handleModeSwitch = (nextMode: TradeMode) => {
    if (nextMode === tradeMode) return;
    setTradeMode(nextMode);
    setLastResponses(null);
    setAiCounterOffer(null);
    if (nextMode === '2team') {
      // Remove any routes to/from Partner C
      const allowed = new Set([userTeam.id, safePartnerB.id]);
      const cPlayerIds = new Set(safePartnerC.players.map((p) => p.id));
      setPlayerDest((prev) => {
        const next: Record<string, string> = {};
        for (const [pid, dst] of Object.entries(prev)) {
          if (!cPlayerIds.has(pid) && allowed.has(dst)) next[pid] = dst;
        }
        return next;
      });
      setPickDest((prev) => {
        const next: Record<string, string> = {};
        for (const [k, dst] of Object.entries(prev)) {
          const fromId = k.split('-')[0];
          if (allowed.has(fromId) && allowed.has(dst)) next[k] = dst;
        }
        return next;
      });
      setCashOut((prev) => {
        const next: Record<string, { toTeamId: string; amount: number }> = {};
        for (const [fromId, entry] of Object.entries(prev)) {
          if (allowed.has(fromId) && allowed.has(entry.toTeamId)) next[fromId] = entry;
        }
        return next;
      });
    }
  };

  const handleChangePartner = (slot: 'B' | 'C', nextId: string) => {
    const prevTeam = slot === 'B' ? safePartnerB : safePartnerC;
    if (slot === 'B') {
      setPartnerBId(nextId);
      if (nextId === safePartnerC.id) {
        const alt = otherTeams.find((t) => t.id !== nextId);
        if (alt) setPartnerCId(alt.id);
      }
    } else {
      setPartnerCId(nextId);
    }

    const removedPlayerIds = new Set(prevTeam.players.map((p) => p.id));
    setPlayerDest((prev) => {
      const next: Record<string, string> = {};
      for (const [pid, dst] of Object.entries(prev)) {
        if (!removedPlayerIds.has(pid) && dst !== prevTeam.id) next[pid] = dst;
      }
      return next;
    });
    setPickDest((prev) => {
      const next: Record<string, string> = {};
      for (const [k, dst] of Object.entries(prev)) {
        const fromId = k.split('-')[0];
        if (fromId !== prevTeam.id && dst !== prevTeam.id) next[k] = dst;
      }
      return next;
    });
    setCashOut((prev) => {
      const next: Record<string, { toTeamId: string; amount: number }> = {};
      for (const [fromId, entry] of Object.entries(prev)) {
        if (fromId !== prevTeam.id && entry.toTeamId !== prevTeam.id) next[fromId] = entry;
      }
      return next;
    });
    setLastResponses(null);
    setAiCounterOffer(null);
  };

  const togglePlayerRoute = (playerId: string, toTeamId: string) => {
    setLastResponses(null);
    setAiCounterOffer(null);
    setPlayerDest((prev) => {
      const next = { ...prev };
      if (next[playerId] === toTeamId) {
        delete next[playerId];
      } else {
        next[playerId] = toTeamId;
      }
      return next;
    });
  };

  const togglePickRoute = (key: string, toTeamId: string) => {
    setLastResponses(null);
    setAiCounterOffer(null);
    setPickDest((prev) => {
      const next = { ...prev };
      if (next[key] === toTeamId) {
        delete next[key];
      } else {
        next[key] = toTeamId;
      }
      return next;
    });
  };

  const setTeamCashTransfer = (fromTeamId: string, toTeamId: string, amount: number) => {
    setLastResponses(null);
    setAiCounterOffer(null);
    setCashOut((prev) => {
      const next = { ...prev };
      if (amount <= 0) {
        delete next[fromTeamId];
      } else {
        next[fromTeamId] = { toTeamId, amount: Math.round(amount) };
      }
      return next;
    });
  };

  const handlePropose = async () => {
    if (!cbaCheck.valid) return;
    if (!leagueSettings.quickAutoNegotiation) {
      openNegotiationDialogue({
        domain: 'trade_negotiation',
        proposal,
      });
      return;
    }
    setLastResponses(aiEval.evaluations);
    if (aiEval.allAccepted) {
      await executeMultiTeamTrade(proposal);
      setPlayerDest({});
      setPickDest({});
      setPickTerms({});
      setCashOut({});
      setAiCounterOffer(null);
    } else {
      const counter = generateAiCounterOfferForProposal({
        teams,
        userTeamId: userTeam.id,
        proposal,
        cba,
        currentDate,
        seasonStartYear,
        tradeDifficulty: leagueSettings.tradeDifficulty,
        enforceSecondApron: leagueSettings.enforceSecondApron,
      });
      setAiCounterOffer(counter);
    }
  };

  const openNegotiationFromBlock = (teamId: string, playerId?: string) => {
    setPartnerBId(teamId);
    if (teamId === safePartnerC.id) {
      const alt = otherTeams.find((t) => t.id !== teamId);
      if (alt) setPartnerCId(alt.id);
    }
    setTradeMode('2team');
    setPlayerDest(playerId ? { [playerId]: userTeam.id } : {});
    setPickDest({});
    setPickTerms({});
    setCashOut({});
    setLastResponses(null);
    setAiCounterOffer(null);
    setSubTab('machine');
  };

  // Group assets by directed leg (FROM -> TO) for the Flow Strip
  const flowLegs = (() => {
    const legMap = new Map<
      string,
      {
        from: Team;
        to: Team;
        players: { id: string; name: string; ovr: number; salary: number }[];
        picks: { key: string; label: string }[];
        cash: number;
      }
    >();

    for (const tr of proposal.playerTransfers) {
      const from = teamsMap.get(tr.fromTeamId);
      const to = teamsMap.get(tr.toTeamId);
      const pl = from?.players.find((p) => p.id === tr.playerId);
      if (!from || !to || !pl) continue;
      const legKey = `${from.id}->${to.id}`;
      if (!legMap.has(legKey)) legMap.set(legKey, { from, to, players: [], picks: [], cash: 0 });
      legMap.get(legKey)!.players.push({ id: pl.id, name: pl.name, ovr: pl.ovr, salary: pl.salary });
    }

    for (const pk of proposal.pickTransfers) {
      const from = teamsMap.get(pk.fromTeamId);
      const to = teamsMap.get(pk.toTeamId);
      if (!from || !to) continue;
      const legKey = `${from.id}->${to.id}`;
      if (!legMap.has(legKey)) legMap.set(legKey, { from, to, players: [], picks: [], cash: 0 });
      legMap.get(legKey)!.picks.push({
        key: `${pk.fromTeamId}-${pk.year}-${pk.round}`,
        label: formatPickTransferLabel(pk),
      });
    }

    for (const ct of proposal.cashTransfers ?? []) {
      const from = teamsMap.get(ct.fromTeamId);
      const to = teamsMap.get(ct.toTeamId);
      if (!from || !to || ct.amount <= 0) continue;
      const legKey = `${from.id}->${to.id}`;
      if (!legMap.has(legKey)) legMap.set(legKey, { from, to, players: [], picks: [], cash: 0 });
      legMap.get(legKey)!.cash += ct.amount;
    }

    return [...legMap.values()];
  })();

  const buyers = otherTeams.filter((t) => stanceMap.get(t.id) === 'Buyer');
  const watchers = otherTeams.filter((t) => stanceMap.get(t.id) === 'Watcher');
  const sellers = otherTeams.filter((t) => stanceMap.get(t.id) === 'Seller');

  const filteredBlock = tradeBlock.filter((e) => {
    if (blockFilter === 'Seller') return e.stance === 'Seller';
    if (blockFilter === 'Watcher') return e.stance === 'Watcher';
    if (blockFilter === 'expiring') return e.player.isExpiring;
    return true;
  });

  const filteredHistory = leagueTrades.filter((tr) => {
    if (historyFilter === 'multi') return tr.isMultiTeam;
    if (historyFilter === 'ai') return tr.isAiGenerated;
    if (historyFilter === 'user') return tr.teams.includes(userTeam.id);
    return true;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Sub-Tab Bar & Deadline Status */}
      <div className="trade-subtabs">
        <div className="trade-subtab-group">
          <button
            id="subtab-trade-warroom"
            className={`trade-subtab-btn ${subTab === 'warroom' ? 'active' : ''}`}
            onClick={() => setSubTab('warroom')}
          >
            <Flame size={14} />
            데드라인 워룸
            {pendingOfferCount > 0 && <span className="badge badge-red">{pendingOfferCount}</span>}
          </button>
          <button
            id="subtab-trade-deadline-live"
            className={`trade-subtab-btn ${subTab === 'deadline_live' ? 'active' : ''}`}
            onClick={() => setSubTab('deadline_live')}
          >
            <Clock size={14} />
            D-Day 48시간 워룸
            <span className="badge badge-red">
              {deadlineCountdown && deadlineCountdown.hoursRemaining > 0
                ? `${deadlineCountdown.hoursRemaining}H`
                : 'LIVE'}
            </span>
          </button>
          <button
            id="subtab-trade-machine"
            className={`trade-subtab-btn ${subTab === 'machine' ? 'active' : ''}`}
            onClick={() => setSubTab('machine')}
          >
            <ArrowLeftRight size={14} />
            트레이드 머신
          </button>
          <button
            id="subtab-trade-finder"
            className={`trade-subtab-btn ${subTab === 'finder' ? 'active' : ''}`}
            onClick={() => setSubTab('finder')}
          >
            <Search size={14} />
            트레이드 파인더
            <span className="badge badge-sky">2·3팀 · TPE</span>
          </button>
          <button
            id="subtab-trade-gm"
            className={`trade-subtab-btn ${subTab === 'gm_market' ? 'active' : ''}`}
            onClick={() => setSubTab('gm_market')}
          >
            <Briefcase size={14} />
            AI 단장 성향 센터
            <span className="badge badge-sky">{teams.length}</span>
          </button>
          <button
            id="subtab-trade-waivers"
            className={`trade-subtab-btn ${subTab === 'waivers' ? 'active' : ''}`}
            onClick={() => setSubTab('waivers')}
          >
            <ShieldAlert size={14} />
            웨이버 와이어
            <span className={`badge ${activeWaiverCount > 0 ? 'badge-amber' : 'badge-muted'}`}>
              {activeWaiverCount}
            </span>
          </button>
          <button
            id="subtab-trade-buyout"
            className={`trade-subtab-btn ${subTab === 'buyout' ? 'active' : ''}`}
            onClick={() => setSubTab('buyout')}
          >
            <UserCheck size={14} />
            바이아웃 마켓
            <span className={`badge ${availableBuyoutCount > 0 ? 'badge-green' : 'badge-muted'}`}>
              {availableBuyoutCount}
            </span>
          </button>
          <button
            id="subtab-trade-block"
            className={`trade-subtab-btn ${subTab === 'block' ? 'active' : ''}`}
            onClick={() => setSubTab('block')}
          >
            <Store size={14} />
            트레이드 블록
            <span className="badge badge-muted">{tradeBlock.length}</span>
          </button>
          <button
            id="subtab-trade-tree"
            className={`trade-subtab-btn ${subTab === 'trade_tree' ? 'active' : ''}`}
            onClick={() => setSubTab('trade_tree')}
          >
            <GitBranch size={14} />
            트레이드 트리 · 픽 계보
          </button>
          <button
            id="subtab-trade-history"
            className={`trade-subtab-btn ${subTab === 'history' ? 'active' : ''}`}
            onClick={() => setSubTab('history')}
          >
            <History size={14} />
            히스토리
            <span className={`badge ${leagueTrades.length > 0 ? 'badge-sky' : 'badge-muted'}`}>
              {leagueTrades.length}
            </span>
          </button>
        </div>

        {/* Deadline Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {isClosed ? (
            <span className="badge badge-red" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px' }}>
              <Clock size={12} />
              트레이드 데드라인 마감 ({deadlineDate})
            </span>
          ) : panicWindow ? (
            <span className="badge badge-amber" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px' }}>
              <Flame size={12} />
              데드라인 D-{daysLeft} ({deadlineDate}) · 셀러 패닉 윈도우
            </span>
          ) : daysLeft > 7 ? (
            <span className="badge badge-sky" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px' }}>
              <Clock size={12} />
              데드라인 D-{daysLeft} ({deadlineDate})
            </span>
          ) : (
            <span className="badge badge-green" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px' }}>
              <CheckCircle2 size={12} />
              오프시즌 트레이드 마켓 오픈
            </span>
          )}
        </div>
      </div>

      {/* Phase 37-C: 실제 2월 데드라인 D-2 자동 발동 긴급 경보 배너 */}
      {deadlineCountdown?.autoTriggeredAtD2 && deadlineCountdown.hoursRemaining > 0 && subTab !== 'deadline_live' && (
        <div
          id="deadline-d2-auto-alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
            padding: '12px 16px',
            borderRadius: 12,
            background: 'linear-gradient(90deg, rgba(232,23,75,0.22), rgba(245,158,11,0.12), rgba(17,24,39,0.94))',
            border: '1px solid rgba(232,23,75,0.55)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="badge badge-red" style={{ fontWeight: 800 }}>
              🚨 2월 데드라인 D-2 자동 경보
            </span>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#fff' }}>
              공식 마감({deadlineDate})까지 잔여 {deadlineCountdown.hoursRemaining}시간 · 시장 과열도{' '}
              {deadlineCountdown.marketTemperature}° ({deadlineCountdown.marketHeatLabel})
            </span>
            <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
              실시간 다자간 입찰전 워룸이 세이브에 영속화되어 가동 중입니다.
            </span>
          </div>
          <button
            id="btn-jump-d2-warroom"
            className="btn btn-primary btn-sm"
            style={{ background: '#e8174b', borderColor: '#fb7185' }}
            onClick={() => setSubTab('deadline_live')}
          >
            <Clock size={13} /> D-Day 48시간 워룸 바로 입장
          </button>
        </div>
      )}

      {/* ======================== SUB-TAB 0: TRADE DEADLINE WAR ROOM ======================== */}
      {subTab === 'warroom' && <WarRoomPanel onSwitchSubTab={(t) => setSubTab(t)} />}

      {/* ======================== SUB-TAB 0-LIVE: PHASE 36-A D-DAY 48H COUNTDOWN WAR ROOM ======================== */}
      {subTab === 'deadline_live' && <DeadlineCountdownWarRoom />}

      {/* ======================== SUB-TAB 0-TREE: PHASE 36-B TRADE TREE LINEAGE ======================== */}
      {subTab === 'trade_tree' && <TradeTreePanel />}

      {/* ======================== SUB-TAB 0A: AI GM TENDENCIES & MARKET CENTER ======================== */}
      {subTab === 'gm_market' && (
        <AiGmMarketPanel
          onSelectTradePartner={(tid) => {
            clearTradePartnerDraft();
            openNegotiationFromBlock(tid);
          }}
        />
      )}

      {/* ======================== SUB-TAB 0B: 48-HOUR WAIVER WIRE ======================== */}
      {subTab === 'waivers' && <WaiverWirePanel />}

      {/* ======================== SUB-TAB 0C: POST-DEADLINE BUYOUT MARKET ======================== */}
      {subTab === 'buyout' && <BuyoutMarketPanel />}

      {/* ======================== SUB-TAB 1A: PHASE 26 MULTI-TEAM TRADE FINDER ======================== */}
      {subTab === 'finder' && (
        <div id="trade-finder-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Search size={17} color="#38bdf8" />
                <h2 className="panel-title">다자간 트레이드 파인더 (2팀 · TPE 흡수 · 3팀 샐러리 중개)</h2>
                <span className="badge badge-sky">보호 픽 · 스왑 자동 조합</span>
              </div>
              <div className="dest-pill-group">
                <button
                  id="btn-finder-mode-acquire"
                  className={`btn btn-sm ${finderMode === 'acquire' ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setFinderMode('acquire');
                    setFinderPlayerId('');
                    setFinderResults(null);
                  }}
                >
                  타겟 선수 영입 탐색
                </button>
                <button
                  id="btn-finder-mode-shop"
                  className={`btn btn-sm ${finderMode === 'shop' ? 'btn-primary' : ''}`}
                  onClick={() => {
                    setFinderMode('shop');
                    setFinderPlayerId('');
                    setFinderResults(null);
                  }}
                >
                  내 선수 매각 탐색
                </button>
              </div>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                선택한 선수에 대해 <strong>2026-27 CBA 규정(에이프런·스테피언·TPE)</strong>과 <strong>AI 단장 승인 기준</strong>을 동시에 통과하는 현실적인 2팀 딜, TPE 단독 흡수 딜, 그리고 제3 구단 샐러리 중개 3팀 다자간 패키지를 자동 탐색합니다.
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {finderMode === 'acquire' && (
                  <select
                    id="select-finder-team"
                    className="search-input"
                    style={{ minWidth: 210 }}
                    value={safeFinderTeam?.id ?? ''}
                    onChange={(e) => {
                      setFinderTeamId(e.target.value);
                      setFinderPlayerId('');
                      setFinderResults(null);
                    }}
                  >
                    {otherTeams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.abbr} — {t.name} ({stanceMap.get(t.id) ?? 'Watcher'})
                      </option>
                    ))}
                  </select>
                )}
                <select
                  id="select-finder-player"
                  className="search-input"
                  style={{ minWidth: 260 }}
                  value={safeFinderPlayer?.id ?? ''}
                  onChange={(e) => {
                    setFinderPlayerId(e.target.value);
                    setFinderResults(null);
                  }}
                >
                  {finderPlayerPool.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.pos} · OVR {p.ovr} · {formatMillions(p.salary)})
                    </option>
                  ))}
                </select>
                <button
                  id="btn-run-trade-finder"
                  className="btn btn-primary"
                  disabled={!safeFinderPlayer || isClosed}
                  onClick={handleRunTradeFinder}
                >
                  <Sparkles size={14} />
                  패키지 즉시 탐색
                </button>
              </div>
            </div>
          </div>

          {finderResults !== null && (
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  탐색 완료 — 즉시 합의 가능한 CBA 합법 패키지 ({finderResults.length}건)
                </h3>
              </div>
              <div className="panel-body">
                {finderResults.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 12 }}>
                    조건을 충족하는 즉시 합의 패키지를 찾지 못했습니다. 상대 프랜차이즈 언터처블 선수이거나 연봉 매칭/TPE 여유가 부족할 수 있습니다. (트레이드 머신에서 직접 조합 후 [AI 역제안 받기]를 활용해 보세요.)
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 12 }}>
                    {finderResults.map((res) => (
                      <div
                        key={res.id}
                        className="settings-card"
                        style={{
                          padding: 12,
                          background: '#0b1220',
                          borderColor:
                            res.modeTag === '3팀 다자간'
                              ? 'rgba(253, 185, 39, 0.45)'
                              : res.modeTag === 'TPE 흡수'
                                ? 'rgba(56, 189, 248, 0.48)'
                                : 'var(--border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span
                              className={`badge ${
                                res.modeTag === '3팀 다자간'
                                  ? 'badge-amber'
                                  : res.modeTag === 'TPE 흡수'
                                    ? 'badge-sky'
                                    : 'badge-green'
                              }`}
                            >
                              {res.modeTag}
                            </span>
                            {res.hasProtectedOrSwap && (
                              <span className="badge badge-sky" style={{ fontSize: 10 }}>
                                🛡️ 보호 픽 · 스왑
                              </span>
                            )}
                            <strong style={{ fontSize: 13 }}>{res.headline}</strong>
                          </div>
                        </div>
                        {res.tpeUsedLabel && (
                          <div style={{ fontSize: 11, color: '#38bdf8' }}>
                            ✨ TPE 단독 흡수: {res.tpeUsedLabel}
                          </div>
                        )}
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11.5 }}>
                          <div style={{ background: 'rgba(34, 197, 94, 0.08)', padding: 8, borderRadius: 6 }}>
                            <div style={{ fontWeight: 700, color: '#4ade80', marginBottom: 4 }}>내 팀 영입 (IN)</div>
                            {res.userInLabels.map((lbl, idx) => (
                              <div key={idx} style={{ color: 'var(--text-primary)' }}>• {lbl}</div>
                            ))}
                          </div>
                          <div style={{ background: 'rgba(232, 23, 75, 0.08)', padding: 8, borderRadius: 6 }}>
                            <div style={{ fontWeight: 700, color: '#fb7185', marginBottom: 4 }}>내 팀 송출 (OUT)</div>
                            {res.userOutLabels.map((lbl, idx) => (
                              <div key={idx} style={{ color: 'var(--text-primary)' }}>• {lbl}</div>
                            ))}
                          </div>
                        </div>
                        {res.thirdTeamNote && (
                          <div style={{ fontSize: 11, color: '#fde68a' }}>
                            🤝 제3팀 중개: {res.thirdTeamNote}
                          </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 'auto', paddingTop: 4 }}>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{res.aiSummary}</span>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => applyProposalToMachine(res.proposal)}
                          >
                            <ArrowLeftRight size={12} />
                            머신으로 불러오기
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================== SUB-TAB 1: 2-TEAM / 3-TEAM MACHINE ======================== */}
      {subTab === 'machine' && (
        <>
          {counterOfferDraft && (
            <div className="urgent-bar" role="status">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, flexWrap: 'wrap' }}>
                <span className="badge badge-amber">역제안 협상 중 (COUNTER OFFER)</span>
                <span style={{ fontSize: 12.5 }}>
                  <strong>
                    {counterOfferDraft.proposingTeamAbbr} GM {counterOfferDraft.proposingGmName}
                  </strong>
                  의 제안을 불러왔습니다. 선수나 드래프트 픽을 추가·변경한 뒤 제안하면 역제안 협상이 완료됩니다.
                </span>
              </div>
              <button
                className="btn btn-sm"
                onClick={() => {
                  clearCounterOfferDraft();
                  clearSelections();
                }}
              >
                <X size={12} />
                역제안 취소
              </button>
            </div>
          )}

          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <h2 className="panel-title">
                  <ArrowLeftRight size={17} color="#fdb927" />
                  2026-27 CBA 다자간 트레이드 머신
                </h2>
                <div className="dest-pill-group">
                  <button
                    id="btn-trade-mode-2"
                    className={`btn btn-sm ${tradeMode === '2team' ? 'btn-primary' : ''}`}
                    onClick={() => handleModeSwitch('2team')}
                  >
                    2팀 딜
                  </button>
                  <button
                    id="btn-trade-mode-3"
                    className={`btn btn-sm ${tradeMode === '3team' ? 'btn-primary' : ''}`}
                    onClick={() => handleModeSwitch('3team')}
                  >
                    <Users size={13} />
                    3팀 다자간 딜
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <select
                  id="select-trade-partner-b"
                  className="search-input"
                  style={{ minWidth: 210 }}
                  value={safePartnerB.id}
                  onChange={(e) => handleChangePartner('B', e.target.value)}
                >
                  {otherTeams.map((t) => {
                    const st = stanceMap.get(t.id) ?? 'Watcher';
                    return (
                      <option key={t.id} value={t.id}>
                        [팀 B] {t.abbr} — {t.name} ({st})
                      </option>
                    );
                  })}
                </select>

                {tradeMode === '3team' && (
                  <select
                    id="select-trade-partner-c"
                    className="search-input"
                    style={{ minWidth: 210 }}
                    value={safePartnerC.id}
                    onChange={(e) => handleChangePartner('C', e.target.value)}
                  >
                    {otherTeams
                      .filter((t) => t.id !== safePartnerB.id)
                      .map((t) => {
                        const st = stanceMap.get(t.id) ?? 'Watcher';
                        return (
                          <option key={t.id} value={t.id}>
                            [팀 C] {t.abbr} — {t.name} ({st})
                          </option>
                        );
                      })}
                  </select>
                )}

                {totalAssetsMoved > 0 && (
                  <button className="btn btn-sm" onClick={clearSelections} title="선택한 자산 모두 초기화">
                    <RotateCcw size={12} />
                    초기화
                  </button>
                )}
              </div>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Live Partner AI GM Tendency Briefing Strip */}
              <PartnerGmBriefingStrip
                partnerTeams={tradeMode === '3team' ? [safePartnerB, safePartnerC] : [safePartnerB]}
              />

              {/* Per-Team Simultaneous CBA Salary & Roster Cards */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(auto-fit, minmax(${tradeMode === '3team' ? '230px' : '270px'}, 1fr))`,
                  gap: 12,
                }}
              >
                {activeTeams.map((team) => {
                  const st = cbaCheck.perTeam[team.id];
                  const cap = getCapTier(team.payroll, cba);
                  const liveSt = stanceMap.get(team.id) ?? 'Watcher';
                  const stInfo = stanceMeta(liveSt);
                  const activeTpes = getActiveTeamTpes(team, currentDate);
                  const maxTpeAmt = activeTpes.reduce((m, t) => Math.max(m, t.amount), 0);
                  return (
                    <div
                      key={team.id}
                      style={{
                        background: 'var(--bg-elevated)',
                        padding: 12,
                        borderRadius: 'var(--radius-sm)',
                        border: `1px solid ${
                          totalAssetsMoved === 0
                            ? 'var(--border-subtle)'
                            : st?.passed
                              ? 'rgba(34, 197, 94, 0.4)'
                              : 'rgba(232, 23, 75, 0.45)'
                        }`,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className="team-monogram"
                            style={{ width: 22, height: 22, fontSize: 10, background: team.colors.primary }}
                          >
                            {team.abbr}
                          </span>
                          <strong style={{ fontSize: 13 }}>{team.abbr}</strong>
                          <span className={`badge badge-${cap.tone}`}>{cap.label}</span>
                        </div>
                        {team.id !== userTeam.id ? (
                          <span className={`badge ${stInfo.badgeClass}`} style={{ fontSize: 10 }}>
                            {liveSt}
                          </span>
                        ) : (
                          <span className="badge badge-sky" style={{ fontSize: 10 }}>
                            MY TEAM
                          </span>
                        )}
                      </div>

                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>송출 → 수령 연봉</div>
                      <div className="font-mono" style={{ fontSize: 14.5, fontWeight: 700, margin: '2px 0' }}>
                        {formatMillions(st?.outSalary ?? 0)} → {formatMillions(st?.inSalary ?? 0)}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)' }}>
                        <span>최대 허용: {formatMillions(st?.maxIn ?? 0)}</span>
                        <span>로스터: {st?.stdCountAfter ?? 0}/15</span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>
                        거래 후 페이롤: <strong className="font-mono">{formatMillions(st?.postPayroll ?? team.payroll)}</strong>
                        {team.hardCap ? ` · ${team.hardCap} AP 하드캡` : ''}
                      </div>
                      {(activeTpes.length > 0 ||
                        st?.usedTpeLabel ||
                        (st?.createdTpeAmount ?? 0) > 0 ||
                        (st?.cashSent ?? 0) > 0 ||
                        (st?.cashReceived ?? 0) > 0 ||
                        (st?.tradeKickerNotes?.length ?? 0) > 0 ||
                        (st?.poisonPillNotes?.length ?? 0) > 0) && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                          {activeTpes.length > 0 && !st?.usedTpeLabel && (
                            <span className="badge badge-muted" style={{ fontSize: 10, padding: '2px 6px' }}>
                              TPE {activeTpes.length}건 (최대 {formatMillions(maxTpeAmt)})
                            </span>
                          )}
                          {st?.usedTpeLabel && (
                            <span className="badge badge-sky" style={{ fontSize: 10, padding: '2px 6px' }}>
                              ✨ TPE 흡수: {st.usedTpeLabel}
                            </span>
                          )}
                          {(st?.createdTpeAmount ?? 0) > 0 && (
                            <span className="badge badge-green" style={{ fontSize: 10, padding: '2px 6px' }}>
                              + 신규 TPE {formatMillions(st!.createdTpeAmount!)} 생성 (1년)
                            </span>
                          )}
                          {(st?.cashSent ?? 0) > 0 && (
                            <span className="badge badge-amber" style={{ fontSize: 10, padding: '2px 6px' }}>
                              💵 현금 송출 -{formatMillions(st!.cashSent!)}
                            </span>
                          )}
                          {(st?.cashReceived ?? 0) > 0 && (
                            <span className="badge badge-green" style={{ fontSize: 10, padding: '2px 6px' }}>
                              💵 현금 수령 +{formatMillions(st!.cashReceived!)}
                            </span>
                          )}
                          {st?.tradeKickerNotes?.map((note, ni) => (
                            <span key={`tk-${ni}`} className="badge badge-amber" style={{ fontSize: 10, padding: '2px 6px' }}>
                              ⚡ {note}
                            </span>
                          ))}
                          {st?.poisonPillNotes?.map((note, ni) => (
                            <span key={`pp-${ni}`} className="badge badge-red" style={{ fontSize: 10, padding: '2px 6px' }}>
                              ☣️ {note}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Live Asset Flow Strip */}
              {flowLegs.length > 0 && (
                <div className="trade-flow-strip">
                  {flowLegs.map((leg) => (
                    <div key={`${leg.from.id}-${leg.to.id}`} className="trade-flow-leg">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: '#fdb927' }}>
                        <span>{leg.from.abbr}</span>
                        <ArrowRight size={12} />
                        <span>{leg.to.abbr}</span>
                      </div>
                      {leg.players.map((p) => (
                        <div key={p.id} className="trade-flow-chip">
                          <span>
                            <strong>{p.name}</strong> ({p.ovr} · {formatMillions(p.salary)})
                          </span>
                          <button
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: 0, display: 'inline-flex' }}
                            onClick={() => togglePlayerRoute(p.id, leg.to.id)}
                            title="제거"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                      {leg.picks.map((pk) => (
                        <div key={pk.key} className="trade-flow-chip" style={{ borderColor: 'rgba(253, 185, 39, 0.35)' }}>
                          <span style={{ color: '#fde68a' }}>🎟 {pk.label}</span>
                          <button
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: 0, display: 'inline-flex' }}
                            onClick={() => togglePickRoute(pk.key, leg.to.id)}
                            title="제거"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ))}
                      {leg.cash > 0 && (
                        <div className="trade-flow-chip" style={{ borderColor: 'rgba(74, 222, 128, 0.4)' }}>
                          <span style={{ color: '#86efac' }}>💵 현금 {formatMillions(leg.cash)}</span>
                          <button
                            style={{ background: 'none', border: 'none', color: 'var(--text-muted)', padding: 0, display: 'inline-flex' }}
                            onClick={() => setTeamCashTransfer(leg.from.id, leg.to.id, 0)}
                            title="현금 제거"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Independent AI GM Interest Meters (1 in 2-team, 2 in 3-team) */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: `repeat(auto-fit, minmax(260px, 1fr))`,
                  gap: 12,
                }}
              >
                {aiEval.evaluations.map((ev) => {
                  const hasAssets = flowLegs.length > 0;
                  const pct = hasAssets ? Math.round(ev.ratio * 100) : 0;
                  const reqPct = Math.round(ev.threshold * 100);
                  const badgeCls = !hasAssets
                    ? 'badge-muted'
                    : ev.accepted
                      ? 'badge-green'
                      : ev.ratio >= ev.threshold - 0.14
                        ? 'badge-amber'
                        : 'badge-red';
                  const badgeLabel = !hasAssets
                    ? '자산 선택 대기'
                    : ev.accepted
                      ? '승인 가능'
                      : ev.ratio >= ev.threshold - 0.14
                        ? '근접'
                        : '부족';
                  const barWidth = hasAssets
                    ? Math.min(100, Math.round((ev.ratio / Math.max(0.1, ev.threshold)) * 88))
                    : 0;
                  return (
                    <div
                      key={ev.teamId}
                      style={{
                        background: 'var(--bg-elevated)',
                        padding: 11,
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 600 }}>
                          {ev.teamAbbr} GM {ev.gmName} ({ev.liveStance})
                        </span>
                        <span className={`badge ${badgeCls}`}>
                          {badgeLabel}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div className="rating-bar-bg" style={{ flex: 1, height: 9 }}>
                          <div
                            className="rating-bar-fill"
                            style={{
                              width: `${barWidth}%`,
                              background: !hasAssets
                                ? '#475569'
                                : ev.accepted
                                  ? '#22c55e'
                                  : ev.ratio >= ev.threshold - 0.14
                                    ? '#f59e0b'
                                    : '#e8174b',
                            }}
                          />
                        </div>
                        <strong className="font-mono" style={{ fontSize: 12.5 }}>
                          {hasAssets ? `${pct}%` : '—'}{' '}
                          <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>/ {reqPct}%</span>
                        </strong>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                        노선: {ev.marketTierLabel ?? ev.direction}
                        {ev.gmArchetypeLabel ? ` · ${ev.gmArchetypeLabel}` : ''}
                        {!hasAssets
                          ? ' · 선수나 드래프트 픽을 선택해 제안을 구성하세요'
                          : panicWindow && ev.liveStance === 'Seller'
                            ? ' · 🔥 데드라인 패닉 할인 적용'
                            : ''}
                      </div>
                      {hasAssets && ev.tendencyNotes && ev.tendencyNotes.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 6 }}>
                          {ev.tendencyNotes.map((note) => (
                            <span
                              key={note}
                              className="badge badge-sky"
                              style={{ fontSize: 10, padding: '2px 6px' }}
                            >
                              {note}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Phase 30: Owner Luxury Tax & Payroll Approval Gate Banner (Trade) */}
              {totalAssetsMoved > 0 && tradeOwnerGate.requiresApproval && (
                <div
                  id="trade-owner-budget-gate"
                  style={{
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(232, 23, 75, 0.12)',
                    border: '1px solid rgba(232, 23, 75, 0.5)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#fda4af', fontWeight: 700, fontSize: 13 }}>
                      <ShieldAlert size={16} color="#e8174b" />
                      💼 구단주 사치세 예산 승인 게이트 — {tradeOwnerGate.policy.ownerName} ({tradeOwnerGate.policy.ownerTitle})
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className="badge badge-red font-mono" style={{ fontSize: 11 }}>
                        예상 사치세 증가 +{formatMillions(tradeOwnerGate.luxuryTaxDelta)}
                      </span>
                      <span className="badge badge-amber font-mono" style={{ fontSize: 11 }}>
                        승인율 {tradeOwnerGate.approvalChancePct}%
                      </span>
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {tradeOwnerGate.reason}
                    {' · '}트레이드 후 연봉 <strong className="font-mono" style={{ color: '#f8fafc' }}>{formatMillions(tradeOwnerGate.projectedPayroll)}</strong>{' '}
                    (승인 상한 {formatMillions(tradeOwnerGate.policy.effectiveApprovedCeiling)})
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      지출 의지 {tradeOwnerGate.policy.spendingWillingness}/100 · 승인 시 이번 시즌 상한선이 상향되어 트레이드 제안이 즉시 해금됩니다.
                    </span>
                    <button
                      id="btn-trade-request-owner-approval"
                      type="button"
                      className="btn btn-sm"
                      style={{
                        borderColor: 'rgba(253, 185, 39, 0.7)',
                        background: 'rgba(253, 185, 39, 0.16)',
                        color: '#fde68a',
                        fontWeight: 700,
                      }}
                      onClick={() => {
                        const dealLabel = `${activeTeams.map((t) => t.abbr).join('↔')} 트레이드`;
                        if (leagueSettings.quickAutoNegotiation) {
                          void requestOwnerBudgetException(userPostTradePayroll, 'trade', dealLabel);
                        } else {
                          openNegotiationDialogue({
                            domain: 'owner_budget',
                            projectedPayroll: userPostTradePayroll,
                            context: 'trade',
                            dealLabel,
                          });
                        }
                      }}
                    >
                      {leagueSettings.quickAutoNegotiation
                        ? `💼 구단주 사치세 예산 승인 요청 (승인율 ${tradeOwnerGate.approvalChancePct}%)`
                        : `💬 구단주 사치세 예산 면담 입장 (기본 승인율 ${tradeOwnerGate.approvalChancePct}%)`}
                    </button>
                  </div>
                </div>
              )}

              {/* CBA Validation Banner & Propose Button */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1 }}>
                  {totalAssetsMoved === 0 ? (
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {tradeMode === '3team'
                        ? '각 구단 선수/픽 행의 목적지 버튼(→ 팀)을 눌러 3팀 다자간 트레이드 패키지를 구성하세요.'
                        : '내 팀과 상대 팀에서 선수나 드래프트 픽을 선택하여 트레이드 패키지를 구성하세요.'}
                    </div>
                  ) : cbaCheck.valid ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#4ade80', fontWeight: 600, fontSize: 13 }}>
                      <CheckCircle2 size={16} />
                      2026-27 NBA CBA 동시 검증 통과 ({activeTeams.length}개 팀 모두 충족)
                      {tradeOwnerGate.requiresApproval ? ' — 구단주 사치세 예산 승인 대기 중' : ' — 트레이드 제안 가능'}
                    </div>
                  ) : (
                    cbaCheck.reasons.map((r, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#fb7185', fontSize: 12 }}>
                        <XCircle size={14} style={{ flexShrink: 0 }} />
                        <span>{r}</span>
                      </div>
                    ))
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {leagueSettings.godMode && leagueSettings.forceTrades && totalAssetsMoved > 0 && (
                    <button
                      id="btn-force-trade"
                      className="btn"
                      style={{
                        borderColor: 'rgba(253, 185, 39, 0.7)',
                        background: 'rgba(253, 185, 39, 0.16)',
                        color: '#fdb927',
                        fontWeight: 700,
                      }}
                      onClick={async () => {
                        await commissionerForceTrade(proposal);
                        clearSelections();
                      }}
                    >
                      ⚡ 강제 트레이드 (God Mode)
                    </button>
                  )}
                  <button
                    id="btn-trade-send-to-planner"
                    className="btn"
                    disabled={totalAssetsMoved === 0}
                    onClick={() => {
                      const label = `${activeTeams.map((t) => t.abbr).join('↔')} 트레이드`;
                      openTradeInFiveYearPlanner(proposal, label);
                    }}
                    style={{
                      borderColor:
                        totalAssetsMoved > 0 ? 'rgba(168, 85, 247, 0.6)' : undefined,
                      background:
                        totalAssetsMoved > 0 ? 'rgba(168, 85, 247, 0.16)' : undefined,
                      color: totalAssetsMoved > 0 ? '#d8b4fe' : undefined,
                      fontWeight: 700,
                    }}
                    title="현재 구성 중인 트레이드 패키지의 향후 5개년 사치세·리피터·2nd Apron 영향을 즉시 시뮬레이션합니다"
                  >
                    📈 5개년 사치세 미리보기
                  </button>
                  <button
                    id="btn-request-ai-counter"
                    className="btn"
                    disabled={totalAssetsMoved === 0 || !cbaCheck.valid || aiEval.allAccepted}
                    onClick={handleRequestAiCounter}
                    style={{
                      borderColor:
                        totalAssetsMoved > 0 && cbaCheck.valid && !aiEval.allAccepted
                          ? 'rgba(56, 189, 248, 0.55)'
                          : undefined,
                      background:
                        totalAssetsMoved > 0 && cbaCheck.valid && !aiEval.allAccepted
                          ? 'rgba(56, 189, 248, 0.14)'
                          : undefined,
                      color:
                        totalAssetsMoved > 0 && cbaCheck.valid && !aiEval.allAccepted
                          ? '#38bdf8'
                          : undefined,
                      fontWeight: 600,
                    }}
                    title="AI 단장에게 가치 차이를 좁힐 최소 보호 픽·스왑 역제안을 요청합니다"
                  >
                    <Sparkles size={14} />
                    AI 역제안 (보호 픽 · 스왑)
                  </button>
                  <button
                    id="btn-propose-trade"
                    className="btn btn-primary"
                    disabled={!cbaCheck.valid || !tradeOwnerGate.allowed}
                    onClick={handlePropose}
                  >
                    <ArrowLeftRight size={14} />
                    {tradeOwnerGate.requiresApproval
                      ? '구단주 예산 승인 필요'
                      : !leagueSettings.quickAutoNegotiation
                        ? tradeMode === '3team'
                          ? '💬 3팀 트레이드 협상실 입장'
                          : '💬 단장 간 트레이드 협상실 입장'
                        : tradeMode === '3team'
                          ? '3팀 트레이드 제안하기'
                          : '트레이드 제안하기'}
                  </button>
                </div>
              </div>

              {/* GM Responses after clicking Propose */}
              {lastResponses && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {lastResponses.map((resp) => (
                    <div
                      key={resp.teamId}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-sm)',
                        background: resp.accepted ? 'rgba(34, 197, 94, 0.14)' : 'rgba(232, 23, 75, 0.12)',
                        border: `1px solid ${resp.accepted ? 'rgba(34, 197, 94, 0.4)' : 'rgba(232, 23, 75, 0.4)'}`,
                        fontSize: 12.5,
                        color: resp.accepted ? '#4ade80' : '#fb7185',
                        fontWeight: 600,
                      }}
                    >
                      {resp.comment}
                    </div>
                  ))}
                </div>
              )}

              {/* Phase 26: AI GM Protected Pick / Swap Counter-Offer Card */}
              {aiCounterOffer && (
                <div
                  id="trade-ai-counter-card"
                  style={{
                    padding: '12px 14px',
                    borderRadius: 'var(--radius-sm)',
                    background: aiCounterOffer.found
                      ? 'linear-gradient(135deg, rgba(56, 189, 248, 0.14), rgba(253, 185, 39, 0.08))'
                      : 'rgba(245, 158, 11, 0.1)',
                    border: `1px solid ${
                      aiCounterOffer.found ? 'rgba(56, 189, 248, 0.48)' : 'rgba(245, 158, 11, 0.42)'
                    }`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ flex: 1, minWidth: 260, display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Sparkles size={15} color={aiCounterOffer.found ? '#38bdf8' : '#fbbf24'} />
                      <strong style={{ fontSize: 13, color: aiCounterOffer.found ? '#7dd3fc' : '#fde68a' }}>
                        {aiCounterOffer.found
                          ? `AI 단장 픽 보호 · 스왑 역제안 도착 (${aiCounterOffer.targetTeamAbbr ?? ''})`
                          : 'AI 단장 역제안 불가 — 추가 주전/유망주 필요'}
                      </strong>
                      <span className="badge badge-amber" style={{ fontSize: 10 }}>
                        {aiCounterOffer.summary}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-primary)', lineHeight: 1.45 }}>
                      {aiCounterOffer.gmQuote}
                    </div>
                    {aiCounterOffer.addedPicks.length > 0 && (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                        {aiCounterOffer.addedPicks.map((pk, idx) => (
                          <span
                            key={`${pk.year}-${pk.round}-${idx}`}
                            className="badge badge-sky"
                            style={{ fontSize: 11, padding: '3px 8px' }}
                          >
                            + 🎟 {formatPickTransferLabel(pk)} → {pk.toTeamId}
                          </span>
                        ))}
                      </div>
                    )}
                    {!aiCounterOffer.found && aiCounterOffer.reason && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{aiCounterOffer.reason}</div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    {aiCounterOffer.found && aiCounterOffer.counterProposal && (
                      <button
                        id="btn-apply-ai-counter"
                        className="btn btn-primary btn-sm"
                        onClick={() => applyProposalToMachine(aiCounterOffer.counterProposal!)}
                      >
                        <Sparkles size={13} />
                        역제안 머신에 적용
                      </button>
                    )}
                    <button
                      className="btn btn-sm"
                      onClick={() => setAiCounterOffer(null)}
                      title="역제안 닫기"
                    >
                      닫기
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 2K 퀵 필터 — 모든 팀 컬럼의 선수 테이블에 공통 적용 */}
          <div className="panel" style={{ marginBottom: 10 }}>
            <PlayerQuickFilterBar
              idPrefix="trade"
              pool={activeTeams.flatMap((t) => t.players.filter((p) => !p.isTwoWay))}
              active={tradeQuickFilters}
              onChange={setTradeQuickFilters}
              matchedCount={activeTeams.reduce(
                (n, t) => n + applyQuickFilters(t.players.filter((p) => !p.isTwoWay), tradeQuickFilters).length,
                0
              )}
              compact
            />
          </div>

          {/* 2-Team or 3-Team Asset Selector Columns */}
          <div className={tradeMode === '3team' ? 'trade-teams-grid-3' : 'trade-teams-grid-2'}>
            {activeTeams.map((team, idx) => {
              const otherDestinations = activeTeams.filter((t) => t.id !== team.id);
              const picksAvail = getTradablePicks(team, seasonStartYear);
              const liveSt = stanceMap.get(team.id) ?? 'Watcher';
              const roleTag = idx === 0 ? '내 팀 (팀 A)' : idx === 1 ? '협상 팀 B' : '제3팀 (팀 C)';

              return (
                <div key={team.id} className="panel">
                  <div className="panel-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <span
                        className="team-monogram"
                        style={{ width: 26, height: 26, fontSize: 11, background: team.colors.primary, flexShrink: 0 }}
                      >
                        {team.abbr}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="truncate-line" style={{ fontSize: 13.5, fontWeight: 700 }}>
                          {team.name}
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {team.wins}승 {team.losses}패 · {liveSt} · {formatMillions(team.payroll)}
                        </div>
                      </div>
                    </div>
                    <span className="badge badge-muted">{roleTag}</span>
                  </div>

                  <div className="table-wrap" style={{ maxHeight: 370, overflowY: 'auto' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>선수명</th>
                          <th>OVR</th>
                          <th>연봉</th>
                          <th style={{ textAlign: 'right' }}>{tradeMode === '3team' ? '송출 대상' : '선택'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {applyQuickFilters(
                          [...team.players].filter((p) => !p.isTwoWay),
                          tradeQuickFilters
                        )
                          .sort((a, b) => b.salary - a.salary)
                          .map((p) => {
                            const destId = playerDest[p.id];
                            const isSelected = Boolean(destId && activeIdSet.has(destId));
                            const hasNtc = p.contract.toUpperCase().includes('NTC');
                            const tradeLock = getActiveTradeRestriction(p, currentDate);
                            const tkInfo = getPlayerTradeKickerInfo(p, cba, seasonStartYear);
                            const ppInfo = getPlayerPoisonPillInfo(p, cba, seasonStartYear);
                            return (
                              <tr
                                key={p.id}
                                className={isSelected ? 'row-selected' : ''}
                                style={{ cursor: tradeMode === '2team' ? 'pointer' : 'default' }}
                                onClick={() => {
                                  if (tradeMode === '2team') {
                                    togglePlayerRoute(p.id, otherDestinations[0].id);
                                  }
                                }}
                              >
                                <td>
                                  <div style={{ fontWeight: 600, fontSize: 12.5, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 3 }}>
                                    <span>{p.name}</span>
                                    {hasNtc && (
                                      <span className="badge badge-red" style={{ fontSize: 9, padding: '1px 4px' }}>
                                        NTC
                                      </span>
                                    )}
                                    {tkInfo.hasKicker && (
                                      <span
                                        className="badge badge-amber"
                                        style={{ fontSize: 9, padding: '1px 4px' }}
                                        title={`트레이드 키커 ${tkInfo.kickerPct}% (이적 시 +${formatMillions(tkInfo.effectiveBonus)} · 맥스 상한 ${formatMillions(tkInfo.maxSalaryCap)})`}
                                      >
                                        ⚡ TK {tkInfo.kickerPct}%
                                      </span>
                                    )}
                                    {ppInfo.active && (
                                      <span
                                        className="badge badge-red"
                                        style={{ fontSize: 9, padding: '1px 4px' }}
                                        title={ppInfo.note ?? `포이즌 필: 발신 ${formatMillions(ppInfo.outgoingMatchingSalary)} vs 수신 ${formatMillions(ppInfo.incomingMatchingSalary)}`}
                                      >
                                        ☣️ 포이즌 필
                                      </span>
                                    )}
                                    {p.isExpiring && (
                                      <span className="badge badge-amber" style={{ fontSize: 9, padding: '1px 4px' }}>
                                        EXP
                                      </span>
                                    )}
                                    {tradeLock && (
                                      <span
                                        className={`badge ${tradeLock.aggregationOnly ? 'badge-amber' : 'badge-red'}`}
                                        style={{ fontSize: 9, padding: '1px 4px' }}
                                        title={tradeLock.reason}
                                      >
                                        {formatTradeRestrictionBadge(tradeLock)}
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                                    {p.pos} · {p.age}세
                                  </div>
                                </td>
                                <td>
                                  <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                                </td>
                                <td className="font-mono" style={{ fontSize: 11.5 }}>
                                  {formatMillions(p.salary)}
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  {tradeMode === '2team' ? (
                                    <input
                                      type="checkbox"
                                      checked={isSelected}
                                      onChange={() => {}}
                                      aria-label={`${p.name} 선택`}
                                    />
                                  ) : (
                                    <div className="dest-pill-group">
                                      {otherDestinations.map((dst) => (
                                        <button
                                          key={dst.id}
                                          className={`dest-pill ${destId === dst.id ? 'active' : ''}`}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            togglePlayerRoute(p.id, dst.id);
                                          }}
                                          title={`${p.name} 선수를 ${dst.abbr}로 송출`}
                                        >
                                          →{dst.abbr}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>

                  {/* Tradable Draft Picks + Phase 25 1R Protection / Swap Terms */}
                  {(() => {
                    const routedFirstRounders = picksAvail.filter((pk) => {
                      if (pk.round !== '1R') return false;
                      const k = `${team.id}-${pk.year}-${pk.round}`;
                      const d = pickDest[k];
                      return Boolean(d && activeIdSet.has(d));
                    });
                    const protectionOptions: PickProtectionType[] = ['unprotected', 'top4', 'top10', 'lottery'];
                    return (
                      <div className="panel-body" style={{ borderTop: '1px solid var(--border-subtle)', padding: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6 }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>
                            트레이드 가능 드래프트 픽 ({picksAvail.length}개)
                          </span>
                          <span style={{ fontSize: 10, color: '#38bdf8' }}>
                            1R 선택 시 보호/스왑 설정 가능
                          </span>
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {picksAvail.map((pk) => {
                            const key = `${team.id}-${pk.year}-${pk.round}`;
                            const destId = pickDest[key];
                            const routed = Boolean(destId && activeIdSet.has(destId));
                            const term = pk.round === '1R' ? pickTerms[key] : undefined;
                            const termTag = routed && pk.round === '1R'
                              ? term?.isSwap
                                ? ' · 스왑'
                                : term && term.protection !== 'unprotected'
                                  ? ` · ${PICK_PROTECTION_META[term.protection].shortLabel}`
                                  : ''
                              : '';

                            if (tradeMode === '2team') {
                              return (
                                <button
                                  key={key}
                                  className={`btn btn-sm ${routed ? 'btn-primary' : ''}`}
                                  onClick={() => togglePickRoute(key, otherDestinations[0].id)}
                                  title={pk.desc}
                                >
                                  {pk.year} {pk.round}
                                  {termTag}
                                </button>
                              );
                            }

                            return (
                              <div key={key} className={`pick-route-chip ${routed ? 'routed' : ''}`} title={pk.desc}>
                                <span style={{ fontWeight: 600 }}>
                                  {pk.year} {pk.round}
                                  {termTag}
                                </span>
                                {otherDestinations.map((dst) => (
                                  <button
                                    key={dst.id}
                                    className={`dest-pill ${destId === dst.id ? 'active' : ''}`}
                                    style={{ padding: '1px 5px', fontSize: 10 }}
                                    onClick={() => togglePickRoute(key, dst.id)}
                                  >
                                    {dst.abbr}
                                  </button>
                                ))}
                              </div>
                            );
                          })}
                        </div>

                        {routedFirstRounders.length > 0 && (
                          <div
                            id={`trade-pick-terms-${team.id}`}
                            style={{
                              marginTop: 10,
                              padding: '8px 10px',
                              borderRadius: 8,
                              background: 'rgba(56,189,248,0.08)',
                              border: '1px solid rgba(56,189,248,0.28)',
                              display: 'grid',
                              gap: 8,
                            }}
                          >
                            <div style={{ fontSize: 10.5, fontWeight: 700, color: '#38bdf8' }}>
                              🛡️ 1라운드 픽 보호 · 스왑 조건 (스왑은 스테피언 룰 미위반)
                            </div>
                            {routedFirstRounders.map((pk) => {
                              const key = `${team.id}-${pk.year}-${pk.round}`;
                              const curTerm = pickTerms[key] ?? { protection: 'unprotected' as PickProtectionType, isSwap: false };
                              const dstAbbr = teamsMap.get(pickDest[key])?.abbr ?? '';
                              return (
                                <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-primary)' }}>
                                    {pk.year} 1R → {dstAbbr}{' '}
                                    <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 400 }}>
                                      ({curTerm.isSwap
                                        ? '상위 픽 스왑 권리'
                                        : PICK_PROTECTION_META[curTerm.protection].label})
                                    </span>
                                  </div>
                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                                    {protectionOptions.map((prot) => {
                                      const active = !curTerm.isSwap && curTerm.protection === prot;
                                      return (
                                        <button
                                          key={prot}
                                          type="button"
                                          className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                                          style={{ fontSize: 10, padding: '2px 7px' }}
                                          onClick={() => {
                                            setLastResponses(null);
                                            setPickTerms((prev) => ({
                                              ...prev,
                                              [key]: { protection: prot, isSwap: false },
                                            }));
                                          }}
                                        >
                                          {PICK_PROTECTION_META[prot].label}
                                        </button>
                                      );
                                    })}
                                    <button
                                      type="button"
                                      className={`btn btn-sm ${curTerm.isSwap ? 'btn-primary' : ''}`}
                                      style={{
                                        fontSize: 10,
                                        padding: '2px 7px',
                                        borderColor: curTerm.isSwap ? '#fdb927' : 'rgba(253,185,39,0.45)',
                                        color: curTerm.isSwap ? undefined : '#fdb927',
                                      }}
                                      onClick={() => {
                                        setLastResponses(null);
                                        setPickTerms((prev) => ({
                                          ...prev,
                                          [key]: { protection: 'unprotected', isSwap: true },
                                        }));
                                      }}
                                    >
                                      픽 스왑
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Phase 29 · 트레이드 현금 (Cash Considerations · $8.495M 한도 · 2nd Apron 송출 금지) */}
                  {(() => {
                    const cashSt = getTeamTradeCashStatus(team, cba, leagueSettings.enforceSecondApron);
                    const curCash = cashOut[team.id];
                    const activeToId =
                      curCash && otherDestinations.some((d) => d.id === curCash.toTeamId)
                        ? curCash.toTeamId
                        : otherDestinations[0].id;
                    const activeAmount = curCash?.amount ?? 0;
                    const presets = [
                      { label: '$0', val: 0 },
                      { label: '$1M', val: 1_000_000 },
                      { label: '$3M', val: 3_000_000 },
                      { label: '$5M', val: 5_000_000 },
                      { label: `최대(${formatMillions(cashSt.remainingSend)})`, val: cashSt.remainingSend },
                    ];
                    const over2ndApronBan =
                      leagueSettings.enforceSecondApron && team.payroll >= cba.secondApron;
                    return (
                      <div
                        id={`trade-cash-controls-${team.id}`}
                        className="panel-body"
                        style={{
                          borderTop: '1px solid var(--border-subtle)',
                          padding: '10px 12px',
                          background: 'rgba(11, 18, 32, 0.55)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#86efac' }}>
                            💵 트레이드 현금 송출 (Cash Considerations)
                          </span>
                          {over2ndApronBan ? (
                            <span className="badge badge-red" style={{ fontSize: 10 }}>
                              ⛔ 2nd Apron 송출 금지
                            </span>
                          ) : (
                            <span className="badge badge-muted font-mono" style={{ fontSize: 10 }}>
                              잔여 {formatMillions(cashSt.remainingSend)} / {formatMillions(cashSt.limit)}
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                          {presets.map((pr) => {
                            const disabled =
                              pr.val > 0 && (over2ndApronBan || pr.val > cashSt.remainingSend);
                            const isActive =
                              pr.val === 0 ? activeAmount === 0 : activeAmount === pr.val && pr.val > 0;
                            return (
                              <button
                                key={pr.label}
                                id={pr.val === 3_000_000 ? `btn-cash-3m-${team.id}` : undefined}
                                type="button"
                                className={`btn btn-sm font-mono ${isActive ? 'btn-primary' : ''}`}
                                style={{ fontSize: 10.5, padding: '2px 7px' }}
                                disabled={disabled}
                                onClick={() => setTeamCashTransfer(team.id, activeToId, pr.val)}
                                title={
                                  over2ndApronBan && pr.val > 0
                                    ? '2nd Apron 초과 구단은 트레이드 현금 송출이 전면 금지됩니다.'
                                    : undefined
                                }
                              >
                                {pr.label}
                              </button>
                            );
                          })}
                          {tradeMode === '3team' && activeAmount > 0 && (
                            <div className="dest-pill-group" style={{ marginLeft: 'auto' }}>
                              {otherDestinations.map((dst) => (
                                <button
                                  key={dst.id}
                                  type="button"
                                  className={`dest-pill ${activeToId === dst.id ? 'active' : ''}`}
                                  style={{ padding: '1px 6px', fontSize: 10 }}
                                  onClick={() => setTeamCashTransfer(team.id, dst.id, activeAmount)}
                                >
                                  →{dst.abbr}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* ======================== SUB-TAB 2: BUYERS / SELLERS & TRADE BLOCK ======================== */}
      {subTab === 'block' && (
        <>
          {/* User's Own Trade Block Management & Instant Offer Shopping */}
          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h3 className="panel-title">
                <Send size={16} color="#38bdf8" />
                내 팀 트레이드 블록 관리 ({userTeam.abbr} · {userTradeBlockIds.length}명 등록 중)
              </h3>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                등록한 선수는 시즌 진행 중 AI 단장들이 소식함으로 영입 오퍼를 보내며, [오퍼 탐색]으로 즉시 제안을 받을 수 있습니다.
              </span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {[...userTeam.players]
                .filter((p) => !p.isTwoWay)
                .sort((a, b) => Number(userTradeBlockIds.includes(b.id)) - Number(userTradeBlockIds.includes(a.id)) || b.ovr - a.ovr)
                .map((p) => {
                  const onBlock = userTradeBlockIds.includes(p.id);
                  return (
                    <div
                      key={p.id}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 9px',
                        borderRadius: 'var(--radius-sm)',
                        background: onBlock ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-elevated)',
                        border: `1px solid ${onBlock ? 'rgba(56, 189, 248, 0.45)' : 'var(--border-subtle)'}`,
                        fontSize: 12,
                      }}
                    >
                      <button className="player-link" style={{ fontSize: 12 }} onClick={() => openPlayerProfile(p.id)}>
                        {p.name}
                      </button>
                      <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`} style={{ height: 20, fontSize: 11 }}>
                        {p.ovr}
                      </span>
                      <button
                        className={`dest-pill ${onBlock ? 'active' : ''}`}
                        onClick={() => toggleUserTradeBlock(p.id)}
                        title={onBlock ? '트레이드 블록 해제' : '트레이드 블록 등록'}
                      >
                        {onBlock ? '등록됨' : '+블록'}
                      </button>
                      <button
                        className="dest-pill"
                        style={{ borderColor: 'rgba(56, 189, 248, 0.5)', color: '#38bdf8' }}
                        onClick={() => shopPlayerForOffers(p.id)}
                        title={`${p.name} 영입 오퍼를 AI 구단들에게 즉시 요청`}
                      >
                        오퍼 탐색
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>

          <div className="market-stance-grid">
            {[
              { title: 'Buyers · 우승 도전 매수세', teams: buyers, tone: '#4ade80', badge: 'badge-green' },
              { title: 'Watchers · 관망 및 밸런스', teams: watchers, tone: '#fbbf24', badge: 'badge-amber' },
              { title: 'Sellers · 리빌딩 매각세', teams: sellers, tone: '#fb7185', badge: 'badge-red' },
            ].map((grp) => (
              <div key={grp.title} className="panel">
                <div className="panel-header">
                  <h3 className="panel-title" style={{ fontSize: 13.5, color: grp.tone }}>
                    {grp.title}
                  </h3>
                  <span className={`badge ${grp.badge}`}>{grp.teams.length}팀</span>
                </div>
                <div className="panel-body" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {grp.teams.map((t) => (
                    <button
                      key={t.id}
                      className="stance-team-pill"
                      onClick={() => openNegotiationFromBlock(t.id)}
                      title={`${t.name} (${t.wins}-${t.losses})와 트레이드 협상 열기`}
                    >
                      <span
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 99,
                          background: t.colors.primary,
                          display: 'inline-block',
                        }}
                      />
                      {t.abbr}
                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                        {t.wins}-{t.losses}
                      </span>
                    </button>
                  ))}
                  {grp.teams.length === 0 && (
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>해당 스탠스 구단 없음</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <h3 className="panel-title">
                <Store size={16} color="#fdb927" />
                리그 트레이드 블록 매물 리스트 ({filteredBlock.length}명)
              </h3>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {(
                  [
                    ['all', '전체'],
                    ['Seller', 'Seller 매물'],
                    ['Watcher', 'Watcher 매물'],
                    ['expiring', '만료 계약(EXP)'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    className={`btn btn-sm ${blockFilter === key ? 'btn-primary' : ''}`}
                    onClick={() => setBlockFilter(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>구단</th>
                    <th>선수명</th>
                    <th>POS</th>
                    <th>나이</th>
                    <th>OVR</th>
                    <th>26-27 연봉</th>
                    <th>매물 배경</th>
                    <th style={{ textAlign: 'right' }}>협상</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBlock.map((entry) => (
                    <tr key={`${entry.teamId}-${entry.player.id}`}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            className="team-monogram"
                            style={{ width: 22, height: 22, fontSize: 10, background: entry.teamColor }}
                          >
                            {entry.teamAbbr}
                          </span>
                          <span className={`badge ${entry.stance === 'Seller' ? 'badge-red' : 'badge-amber'}`}>
                            {entry.stance}
                          </span>
                        </div>
                      </td>
                      <td>
                        <button className="player-link" onClick={() => openPlayerProfile(entry.player.id)}>
                          {entry.player.name}
                        </button>{' '}
                        {entry.player.isExpiring && <span className="badge badge-amber">EXP</span>}
                      </td>
                      <td>{entry.player.pos}</td>
                      <td>{entry.player.age}</td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(entry.player.ovr)}`}>{entry.player.ovr}</span>
                      </td>
                      <td className="font-mono">{formatMoney(entry.player.salary)}</td>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{entry.reason}</td>
                      <td style={{ textAlign: 'right' }}>
                        <button
                          className="btn btn-sm btn-sky"
                          onClick={() => openNegotiationFromBlock(entry.teamId, entry.player.id)}
                        >
                          협상 시작
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredBlock.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                        조건에 해당하는 트레이드 블록 매물이 없습니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ======================== SUB-TAB 3: LEAGUE TRADE HISTORY ======================== */}
      {subTab === 'history' && (
        <div className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <h3 className="panel-title">
              <History size={16} color="#38bdf8" />
              리그 공식 트레이드 히스토리 ({filteredHistory.length}건)
            </h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  ['all', `전체 (${leagueTrades.length})`],
                  ['multi', '3팀 빅딜'],
                  ['ai', 'AI 자율 트레이드'],
                  ['user', '내 팀 거래'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  className={`btn btn-sm ${historyFilter === key ? 'btn-primary' : ''}`}
                  onClick={() => setHistoryFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {filteredHistory.length === 0 ? (
              <div
                style={{
                  padding: '28px 16px',
                  textAlign: 'center',
                  color: 'var(--text-secondary)',
                  background: 'var(--bg-elevated)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <div style={{ fontWeight: 700, marginBottom: 6 }}>아직 기록된 리그 트레이드가 없습니다.</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  정규시즌이 개막(10월 20일)하면 29개 AI 구단이 데드라인(2월 4일)까지 실시간 성적과 샐러리캡에 맞춰
                  자율적으로 2팀·3팀 트레이드를 진행하며, 모든 속보가 소식함과 이곳에 실시간 기록됩니다.
                </div>
              </div>
            ) : (
              filteredHistory.map((tr) => (
                <div key={tr.id} className={`trade-history-card ${tr.isMultiTeam ? 'multi' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {tr.isMultiTeam && <span className="badge badge-amber">3팀 빅딜</span>}
                      <span className={`badge ${tr.isAiGenerated ? 'badge-sky' : 'badge-green'}`}>
                        {tr.isAiGenerated ? 'AI 자율 거래' : '내 팀 성사'}
                      </span>
                      <strong style={{ fontSize: 14 }}>{tr.headline}</strong>
                    </div>
                    <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      {tr.season} · {tr.date}
                    </span>
                  </div>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(auto-fit, minmax(210px, 1fr))`,
                      gap: 10,
                    }}
                  >
                    {tr.summary.map((s) => {
                      const tObj = teamsMap.get(s.teamId);
                      return (
                        <div
                          key={s.teamId}
                          style={{
                            background: 'var(--bg-elevated)',
                            padding: 10,
                            borderRadius: 'var(--radius-sm)',
                            border: '1px solid var(--border-subtle)',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                            <span
                              className="team-monogram"
                              style={{
                                width: 20,
                                height: 20,
                                fontSize: 9.5,
                                background: tObj?.colors.primary ?? '#334155',
                              }}
                            >
                              {s.teamId}
                            </span>
                            <strong style={{ fontSize: 12.5 }}>{s.teamId} 영입 자산</strong>
                          </div>
                          <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                            {s.receivedPlayers.map((pl, idx) => (
                              <li key={`p-${idx}`} style={{ color: 'var(--text-primary)' }}>
                                {pl}
                              </li>
                            ))}
                            {s.receivedPicks.map((pk, idx) => (
                              <li key={`k-${idx}`} style={{ color: '#fde68a' }}>
                                🎟 {pk}
                              </li>
                            ))}
                            {s.receivedPlayers.length === 0 && s.receivedPicks.length === 0 && <li>없음</li>}
                          </ul>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
